package android.content;
public interface SharedPreferences {
    String getString(String s,String d);
    long getLong(String s,long d);
    boolean getBoolean(String s, boolean d);
    Editor edit();
    public interface Editor {
        void apply();
        Editor putString(String key,String value);
        Editor putLong(String key,long value);
        Editor putBoolean(String key,boolean value);
        Editor remove(String key);
    }
}
