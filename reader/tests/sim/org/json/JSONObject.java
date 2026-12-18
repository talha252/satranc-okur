package org.json;
import java.util.*;
public class JSONObject {
   public static final Map<String, JSONObject> fixtures=new HashMap<>();
   final Map<String,Object> m = new HashMap<>();
   public JSONObject(){}
   public JSONObject(String raw){m.putAll(fixtures.get(raw).m);}
   public JSONObject put(String key, Object val){m.put(key,val);return this;}
   public JSONObject put(String key, long val){m.put(key,val);return this;}
   public JSONObject put(String key, boolean val){m.put(key,val);return this;}
   public Object opt(String key){return m.get(key);}
}
