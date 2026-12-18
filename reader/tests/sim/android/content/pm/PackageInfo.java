package android.content.pm;
public class PackageInfo {
    public String packageName,versionName;
    public int versionCode;
    public SigningInfo signingInfo;
    public Signature[] signatures;
    public long getLongVersionCode(){return versionCode;}
    public PackageInfo(String name,int code,Signature... keys){
        packageName=name;versionCode=code;versionName=code==5?"0.4.0":code==4?"0.3.1":"0.3.0";signatures=keys;signingInfo=new SigningInfo(keys);
    }
}
