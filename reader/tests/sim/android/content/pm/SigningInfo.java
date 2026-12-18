package android.content.pm;
public class SigningInfo {
    public Signature[] keys;
    public Signature[] getApkContentsSigners(){return keys;}
    SigningInfo(Signature[] keys){this.keys=keys;}
}
