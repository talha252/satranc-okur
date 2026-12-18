package android.content;
import java.io.File;
import android.content.pm.PackageManager;
public class Context {
    public String id = "app.satrancvs.okur";
    public File dir;
    public SharedPreferences p;
    public PackageManager pm = new PackageManager();
    public String getPackageName(){return id;}
    public File getDir(String name,int flags){return dir;}
    public SharedPreferences getSharedPreferences(String s,int mode){return p;}
    public PackageManager getPackageManager(){return pm;}
}
