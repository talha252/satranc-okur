package android.content.pm;
public class PackageManager {
    public PackageInfo self, candidate;
    public PackageInfo getPackageInfo(String pkg, int flags) {return self;}
    public PackageInfo getPackageArchiveInfo(String path, int flags) {return candidate;}
    public static class NameNotFoundException extends Exception {}
}
