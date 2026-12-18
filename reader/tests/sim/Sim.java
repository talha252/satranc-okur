package app.satrancvs.okur;
import android.content.*;
import android.content.pm.*;
import android.os.Build;
import java.io.*;
import java.net.*;
import java.nio.file.*;
import java.security.cert.Certificate;
import java.util.*;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

public class Sim {
    static final String HASH = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
    static int requests, packages, checks;
    static int status=200;
    static String fixture="new", body="abc";
    static class Fake extends HttpsURLConnection {
        Fake(URL u){super(u);requests++;}
        public int getResponseCode(){return status;}
        public long getContentLengthLong(){return -1;}
        public InputStream getInputStream() {
            if(url.getPath().endsWith(".json")) return new ByteArrayInputStream(fixture.getBytes());
            packages++;
            return new ByteArrayInputStream(body.getBytes());
        }
        public void disconnect(){}
        public void connect(){}
        public boolean usingProxy(){return false;}
        public String getCipherSuite(){return null;}
        public Certificate[] getLocalCertificates(){return null;}
        public Certificate[] getServerCertificates(){return null;}
    }
    static class Prefs implements SharedPreferences, SharedPreferences.Editor {
        Map<String,Object> map = new HashMap<>();
        public String getString(String s, String d){return (String)map.getOrDefault(s,d);}
        public boolean getBoolean(String s,boolean d){return (Boolean)map.getOrDefault(s,d);}
        public long getLong(String s,long d){return (Long)map.getOrDefault(s,d);}
        public Prefs edit(){return this;}
        public Prefs putString(String s,String v){map.put(s,v);return this;}
        public Prefs putLong(String s,long v){map.put(s,v);return this;}
        public Prefs putBoolean(String s,boolean v){map.put(s,v);return this;}
        public Prefs remove(String s){map.remove(s);return this;}
        public void apply(){}
    }
    static void expect(boolean b){ if(!b) throw new AssertionError("failed "+(checks+1)); checks++; }
    static boolean state(Context c,String s){return s.equals(Updates.status(c).opt("state"));}
    static void probe(int sdk) throws Exception {
        Build.VERSION.SDK_INT=sdk;
        Context c=new Context();
        Prefs prefs = new Prefs();
        c.p=prefs;c.dir=Files.createTempDirectory("okur").toFile();
        Signature valid = new Signature(), impostor = new Signature();
        c.pm.self=new PackageInfo(c.id,4,valid);
        for(int code : new int[]{3,4,5}){
            JSONObject.fixtures.put("v"+code,new JSONObject().put("packageName",c.id)
             .put("versionCode",code).put("versionName",code==5?"0.4.0":code==4?"0.3.1":"0.3.0")
             .put("size",3).put("url","okur.apk").put("sha256",HASH));
        }
        requests=packages=0;
        expect(UpdateRelease.PRIVATE_FEED.endsWith(":9445/latest.json"));
        expect(state(c,"current") && Boolean.TRUE.equals(Updates.status(c).opt("privateFeed")));
        expect(Boolean.TRUE.equals(Updates.status(c).opt("unmetered")));
        Updates.unmetered(c,false);
        expect(Boolean.FALSE.equals(Updates.status(c).opt("unmetered")));
        Updates.automatic(c,false);
        expect(state(c,"disabled"));
        expect(Updates.check(c)&&requests==0);
        Updates.automatic(c,true);
        expect(state(c,"current"));
        prefs.putString("feed","");
        expect(state(c,"disabled"));
        expect(Updates.check(c)&&requests==0);
        Updates.automatic(c,true);
        expect(UpdateRelease.PRIVATE_FEED.equals(prefs.getString("feed","")));
        prefs.putString("feed","https://example.invalid/latest.json");
        Updates.automatic(c,false);
        Updates.automatic(c,true);
        expect(Boolean.FALSE.equals(Updates.status(c).opt("privateFeed")));
        expect("https://example.invalid/latest.json".equals(prefs.getString("feed","")));
        fixture="v3";
        expect(Updates.check(c)&&state(c,"current")&&packages==0);
        fixture="v4";
        expect(Updates.check(c)&&state(c,"current")&&packages==0);
        fixture="v5";
        for(PackageInfo invalid:new PackageInfo[]{
            null,new PackageInfo(c.id,5,impostor),new PackageInfo(c.id,5),
            new PackageInfo("wrong.package",5,valid),new PackageInfo(c.id,4,valid),
            new PackageInfo(c.id,6,valid),new PackageInfo(c.id,5,valid,impostor)
        }) {
            c.pm.candidate=invalid;
            expect(!Updates.check(c)&&state(c,"error")&&c.dir.list().length==0);
        }
        c.pm.candidate=new PackageInfo(c.id,5,valid);
        c.pm.candidate.versionName="0.4.1";
        expect(!Updates.check(c)&&state(c,"error")&&c.dir.list().length==0);
        c.pm.candidate.versionName="0.4.0";
        body="abx";
        expect(!Updates.check(c)&&state(c,"error")&&c.dir.list().length==0);
        body="abc";
        expect(Updates.check(c)&&state(c,"ready")&&c.dir.list().length==1);
        expect("0.4.0".equals(Updates.status(c).opt("version")));
        int count=packages;
        Updates.automatic(c,false);
        int before=requests;
        expect(state(c,"disabled")&&"".equals(Updates.status(c).opt("version")));
        expect(Updates.check(c)&&requests==before&&packages==count);
        Updates.automatic(c,true);
        expect(state(c,"ready"));
        expect(Updates.check(c)&&state(c,"ready")&&packages==count);
        status=404;
        expect(!Updates.check(c)&&state(c,"ready")&&Boolean.TRUE.equals(Updates.status(c).opt("lastCheckFailed")));
        status=200;
        Files.write(c.dir.listFiles()[0].toPath(),new byte[]{65,66,67});
        body="abd";
        expect(!Updates.check(c)&&state(c,"error")&&c.dir.list().length==0);
        body="abc";
        expect(Updates.check(c)&&state(c,"ready")&&c.dir.list().length==1);
        c.pm.self=new PackageInfo(c.id,5,valid);
        expect(state(c,"current"));
        expect(Updates.check(c)&&state(c,"current")&&c.dir.list().length==0);
        c.dir.delete();
    }
    public static void main(String[] args) throws Exception {
       URL.setURLStreamHandlerFactory(protocol->new URLStreamHandler(){
          public URLConnection openConnection(URL u){if(!"https".equals(protocol))throw new AssertionError();return new Fake(u);}
       });
       probe(26);
       probe(35);
       System.out.println(checks+" checks passed with simulated Android 26 + 35");
    }
}
