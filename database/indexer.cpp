// SPDX-License-Identifier: MIT
// Read PGN from stdin, never run a database rebuild against a serving file.
#include <sqlite3.h>
#include <algorithm>
#include <array>
#include <iostream>
#include <map>
#include <stdexcept>
#include <string>
#include <string_view>
#include <ctime>
using namespace std;
static sqlite3 *db;
static void check(int rc) {
    if(rc!=SQLITE_OK && rc!=SQLITE_DONE) throw runtime_error(sqlite3_errmsg(db));
}
static void sql(const char *s){check(sqlite3_exec(db,s,nullptr,nullptr,nullptr));}
static sqlite3_stmt *prepare(const char *s) {
    sqlite3_stmt *q=nullptr; check(sqlite3_prepare_v2(db,s,-1,&q,nullptr));return q;
}
static void bindstr(sqlite3_stmt* q, int n,const string &s) {
    check(sqlite3_bind_text(q,n,s.data(),int(s.size()),SQLITE_TRANSIENT));
}
static void run(sqlite3_stmt *q){check(sqlite3_step(q));check(sqlite3_reset(q));}
static void repl(string &s,const string &a,const string &b) {
    size_t i=0;
    while((i=s.find(a,i))!=string::npos){s.replace(i,a.size(),b);i+=b.size();}
}
static string utf(string_view in) {
    string out;
    for(size_t i=0;i<in.size();){
        unsigned char c=in[i];
        if(c<128){ if(c>=32 && c!=127 && c!='\\' && c!='"' && c!='<' && c!='>') out+=c;i++;continue; }
        int n=c>=194 && c<=223 ? 2 : c>=224 && c<=239 ? 3 : c>=240 && c<=244 ? 4 : 0;
        bool ok=n && i+n<=in.size();
        for(int j=1;ok && j<n;j++) ok=(in[i+j]&192)==128;
        if(ok){
            unsigned char k=in[i+1];
            if((c==224&&k<160)||(c==237&&k>159)||(c==240&&k<144)||(c==244&&k>143))ok=false;
        }
        if(ok){out+=in.substr(i,n);i+=n;}
        else { if(c>=160){out+=char(192|(c>>6));out+=char(128|(c&63));} i++; }
    }
    while(!out.empty() && out.back()==' ')out.pop_back();
    return out;
}
static string folded(string s){
    if(any_of(s.begin(),s.end(),[](unsigned char x){return x>127;})){
        repl(s,"ı","i");repl(s,"İ","I");repl(s,"ß","ss");repl(s,"ø","o");repl(s,"Ø","O");
        repl(s,"ł","l");repl(s,"Ł","L");repl(s,"Đ","D");repl(s,"đ","d");
    }
    return s;
}
// Only export the played line. Keep player credits, date, outcome and source.
static string lineOfPlay(const string &s,const string &outcome){
    string answer;answer.reserve(min(s.size(),size_t(800)));
    int depth=0,ply=0;bool brace=false,semicolon=false,done=false;
    for(size_t i=0;i<s.size();){
        char c=s[i++];
        if(semicolon){if(c=='\n')semicolon=false;continue;}
        if(brace){if(c=='}')brace=false;continue;}
        if(c=='{'){brace=true;continue;}
        if(c==';'){semicolon=true;continue;}
        if(c=='('){depth++;continue;}
        if(c==')'){if(--depth<0)return {};continue;}
        if(depth || c<=' ' || c=='.')continue;
        size_t start=i-1;
        while(i<s.size() && s[i]>' ' && s[i]!='(' && s[i]!=')' && s[i]!='{' && s[i]!=';' && s[i]!='$')i++;
        string_view w(s.data()+start,i-start);
        if(w[0]=='$')continue;
        if(w=="1-0"||w=="0-1"||w=="1/2-1/2"||w=="*"){
            if(w!=outcome)return {};
            done=true;break;
        }
        size_t dot=w.find_last_of('.');
        if(dot!=string_view::npos)w.remove_prefix(dot+1);
        while(!w.empty() && (w.back()=='!'||w.back()=='?'))w.remove_suffix(1);
        if(w.empty())continue;
        if(w.size()>12||w.size()<2||ply>=700)return {};
        for(char ch:w) if(string_view("abcdefghxKQRBNO123456780=+#-").find(ch)==string_view::npos)return {};
        if(ply)answer+=' ';
        if(ply%2==0){answer+=to_string(1+ply/2);answer+=". ";}
        if(w[0]=='0'){for(char ch:w)answer+=(ch=='0'?'O':ch);}
        else answer+=w;
        ply++;
    }
    if(!done||!ply||depth||brace)return {};
    return answer+" "+outcome;
}
int main(int argc,char**argv) try{
    if(argc!=3) throw runtime_error("usage: indexer NEW_FILE 1|2 < input.pgn");
    int src=stoi(argv[2]);if(src!=1&&src!=2)return 2;
    ios::sync_with_stdio(false);cin.tie(nullptr);
    check(sqlite3_open(argv[1],&db));
    sql("PRAGMA journal_mode=OFF; PRAGMA synchronous=OFF; PRAGMA locking_mode=EXCLUSIVE;"
        "PRAGMA cache_size=-84000; PRAGMA temp_store=FILE; PRAGMA mmap_size=0;");
    if(src==1)sql("CREATE TABLE games(id INTEGER PRIMARY KEY,white TEXT,black TEXT,event TEXT,site TEXT,date TEXT,round TEXT,result TEXT,eco TEXT,source INTEGER,url TEXT,moves TEXT);"
        "CREATE VIRTUAL TABLE idx USING fts5(w,b,ev,yr,eco,content='',detail=column,columnsize=0,tokenize='unicode61 remove_diacritics 2');"
        "CREATE TABLE counts(source INTEGER PRIMARY KEY,n INTEGER,skipped INTEGER,minyear INTEGER,maxyear INTEGER);"
        "CREATE TABLE build(updated TEXT);");
    auto insert=prepare("INSERT INTO games(white,black,event,site,date,round,result,eco,source,url,moves) VALUES(?,?,?,?,?,?,?,?,?,?,?)");
    auto index=prepare("INSERT INTO idx(rowid,w,b,ev,yr,eco) VALUES(?,?,?,?,?,?)");
    sql("BEGIN");
    long n=0,skipped=0;int minyear=9999,maxyear=0;
    enum {W,B,E,S,D,R,RESULT,ECO,URL,VAR,FEN,UTC,NAME,LENGTH};
    const map<string_view,int> keys={{"White",W},{"Black",B},{"Event",E},{"Site",S},{"Date",D},
        {"Round",R},{"Result",RESULT},{"ECO",ECO},{"GameURL",URL},{"Variant",VAR},{"FEN",FEN},
        {"UTCDate",UTC},{"BroadcastName",NAME}};
    string line,moves;array<string,LENGTH> h;
    bool oversize=false;
    auto save=[&](){
        auto& r=h[RESULT];
        if(oversize || (r!="1-0"&&r!="0-1"&&r!="1/2-1/2")||h[W].empty()||h[B].empty()||
           (!h[VAR].empty()&&h[VAR]!="Standard")||(!h[FEN].empty() && h[FEN].find("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - ")!=0))return false;
        string san=lineOfPlay(moves,r);if(san.empty())return false;
        if(h[D].empty()||h[D][0]=='?')h[D]=h[UTC];
        string year=h[D].substr(0,4);
        if(year.size()!=4||year.find_first_not_of("0123456789")!=string::npos ||year<"1500"||year>"2026")return false;
        if(h[E].empty()||h[E]=="?")h[E]=h[NAME];
        if(h[D].size()!=10)h[D]=year+".??.??";
        if(h[URL].find("https://lichess.org/broadcast/")!=0 || src!=2)h[URL].clear();
        for(int i=0;i<8;i++)bindstr(insert,i+1,h[i]);
        check(sqlite3_bind_int(insert,9,src));bindstr(insert,10,h[URL]);bindstr(insert,11,san);run(insert);
        check(sqlite3_bind_int64(index,1,sqlite3_last_insert_rowid(db)));
        bindstr(index,2,folded(h[W]));bindstr(index,3,folded(h[B]));
        bindstr(index,4,folded(h[E]+" "+h[S]+" "+h[NAME]));bindstr(index,5,year);bindstr(index,6,h[ECO]);run(index);
        int y=stoi(year);minyear=min(minyear,y);maxyear=max(maxyear,y);
        if(++n%100000==0){sql("COMMIT;BEGIN");cerr<<"indexed "<<n<<" skipped "<<skipped<<endl;}
        return true;
    };
    auto flush=[&](){
        if((!h[E].empty()||!h[W].empty()||!moves.empty())&&!save())skipped++;
        for(auto &v:h)v.clear();
        moves.clear();oversize=false;
    };
    while(getline(cin,line)){
        if(!line.empty() && line.back()=='\r')line.pop_back();
        if(line.compare(0,3,"\xef\xbb\xbf")==0)line.erase(0,3);
        if(line.empty())continue;
        if(line[0]=='['){
            if(line.compare(0,7,"[Event ")==0)flush();
            size_t sp=line.find(' '),q=line.find('"'),e=line.rfind('"');
            if(sp<2 || sp>36 || q>=e || e-q>600)continue;
            auto k=keys.find(string_view(line.data()+1,sp-1));
            if(k!=keys.end())h[k->second]=utf(string_view(line.data()+q+1,e-q-1));
        }else if(line[0]!='%'){
            if(moves.size()+line.size()>262144)oversize=true;
            else{moves+=line;moves+='\n';}
        }
    }
    flush();
    if(cin.bad()||!n)throw runtime_error("empty or interrupted input");
    auto stats=prepare("INSERT INTO counts VALUES(?,?,?,?,?)");
    int j=1;
    for(long value:{long(src),n,skipped,long(minyear),long(maxyear)})check(sqlite3_bind_int64(stats,j++,value));
    run(stats);
    sql("DELETE FROM build;INSERT INTO build VALUES(strftime('%Y-%m-%dT%H:%M:%SZ','now')); COMMIT;");
    cerr<<"done "<<src<<" indexed "<<n<<" skipped "<<skipped<<" years "<<minyear<<"-"<<maxyear<<endl;
    sqlite3_finalize(insert);sqlite3_finalize(index);sqlite3_finalize(stats);check(sqlite3_close(db));return 0;
}catch(const exception&e){cerr<<e.what()<<endl;return 1;}
