package app.satrancvs.okur;
import java.io.*;
import java.net.*;
import java.nio.file.*;
import java.security.cert.Certificate;
import java.util.Arrays;
import javax.net.ssl.HttpsURLConnection;

public class UpdateReleaseTest {
    private static final String ID = "app.satrancvs.okur";
    private static final String HASH = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
    private static final URI FEED = URI.create("https://example.invalid/release/latest.json");
    private static final byte[] ABC = new byte[]{'a','b','c'};
    private static int count;
    private static void assertTrue(boolean value) {
        if (!value) throw new AssertionError("test " + (count+1));
        count++;
    }
    private interface Action { void run() throws Exception; }
    private static void reject(Action f) throws Exception {
        try {f.run();} catch (IOException | IllegalArgumentException expected) {count++; return;}
        throw new AssertionError("unexpected success " + (count+1));
    }
    private static UpdateRelease change(int index, Object value) {
        Object[] args = {ID,5,"0.4.0","Satranc-Okur-5.apk",HASH,3L};
        args[index] = value;
        return new UpdateRelease(ID,FEED,args[0],args[1],args[2],args[3],args[4],args[5]);
    }
    private static byte[] body;
    private static String location;
    private static int status;
    private static long length = -1;
    private static int calls;
    private static class Fake extends HttpsURLConnection {
        Fake(URL url) { super(url); calls++; }
        public int getResponseCode() { if(getInstanceFollowRedirects()) throw new AssertionError(); return status; }
        public String getHeaderField(String key) { return location; }
        public long getContentLengthLong() { return length; }
        public InputStream getInputStream() { return new ByteArrayInputStream(body); }
        public void connect() {}
        public void disconnect() {}
        public boolean usingProxy(){return false;}
        public String getCipherSuite(){return null;}
        public Certificate[] getLocalCertificates(){return null;}
        public Certificate[] getServerCertificates(){return null;}
    }
    private static void transfer(UpdateRelease r, byte[] data) throws Exception {
        UpdateRelease.transfer(new ByteArrayInputStream(data),null,r,System.nanoTime());
    }
    private static final URI PRIVATE = URI.create(UpdateRelease.PRIVATE_FEED);
    private static UpdateRelease fromPrivate(String path) {
        return new UpdateRelease(ID,PRIVATE,ID,9,"0.7.0",path,HASH,3);
    }
    private static byte[] receive(String response, UpdateRelease release) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        PrivateFeed.response(new ByteArrayInputStream(response.getBytes("US-ASCII")),out,release,System.nanoTime());
        return out.toByteArray();
    }
    private static void privateFeedTests() throws Exception {
        String name = "Satranc-Okur-9.apk";
        UpdateRelease r = fromPrivate(name);
        assertTrue(r.apk.equals(PRIVATE.resolve(name)));
        assertTrue(fromPrivate("/"+name).apk.equals(r.apk));
        assertTrue(fromPrivate(r.apk.toString()).apk.equals(r.apk));
        assertTrue(PrivateFeed.path(PRIVATE,null).equals("/latest.json"));
        assertTrue(PrivateFeed.path(r.apk,r).equals("/"+name));
        assertTrue(PrivateFeed.handles(PRIVATE));
        assertTrue(!PrivateFeed.handles(FEED));
        reject(()->PrivateFeed.path(PRIVATE,r));
        reject(()->PrivateFeed.path(r.apk,null));
        reject(()->PrivateFeed.path(URI.create(PRIVATE.toString().replace(":9445/",":9443/")),null));
        reject(()->PrivateFeed.path(URI.create(PRIVATE+"?debug"),null));
        reject(()->PrivateFeed.path(URI.create(PRIVATE.toString().replace("https:","http:")),null));
        reject(()->PrivateFeed.path(PRIVATE.resolve("/latest.txt"),null));
        reject(()->PrivateFeed.path(FEED,null));
        reject(()->UpdateRelease.manifest(PRIVATE.resolve("unexpected.txt")));
        for(String path:new String[]{"../"+name,"/"+name+"?foo","/"+name+"#here","/Satranc-Okur-8.apk",
                "/other.apk","//example.invalid/"+name,r.apk.toString().replace(":9445/",":444/"),
                "https://example.invalid/"+name,"./"+name,"/prefix/"+name,"/latest.json"})
            reject(()->fromPrivate(path));
        javax.net.ssl.SSLParameters params=PrivateFeed.parameters(new javax.net.ssl.SSLParameters());
        assertTrue(params.getEndpointIdentificationAlgorithm().equals("HTTPS"));
        assertTrue(params.getServerNames().size()==1);
        assertTrue(((javax.net.ssl.SNIHostName)params.getServerNames().get(0)).getAsciiName().equals(PRIVATE.getHost()));
        String status="HTTP/1.1 200 OK\r\n", fixed="Content-Length: 3\r\n\r\n";
        String chunk="Transfer-Encoding: chunked\r\n\r\n";
        assertTrue(Arrays.equals(ABC,receive(status+fixed+"abc",r)));
        assertTrue(Arrays.equals(ABC,receive(status+"Content-Encoding: identity\r\n"+fixed+"abc",r)));
        assertTrue(Arrays.equals(ABC,receive(status+chunk+"1\r\na\r\n2\r\nbc\r\n0\r\n\r\n",r)));
        assertTrue(Arrays.equals(ABC,receive(status+chunk+"3\r\nabc\r\n0\r\n\r\n",null)));
        reject(()->receive(status+fixed+"ABc",r));
        reject(()->receive(status+fixed+"ab",r));
        reject(()->receive(status+"Content-Length: 2\r\n\r\nab",r));
        reject(()->receive(status+"Content-Length: 32769\r\n\r\n",null));
        reject(()->receive(status+"Content-Encoding: gzip\r\n"+fixed+"abc",r));
        reject(()->receive(status+"Transfer-Encoding: deflate\r\n"+fixed+"abc",r));
        reject(()->receive(status+"Content-Length: 3\r\n"+fixed+"abc",r));
        reject(()->receive(status+"Content-Length: 3\r\n"+chunk+"3\r\nabc\r\n0\r\n\r\n",r));
        reject(()->receive(status+"Content-Range: bytes 0-2/5\r\n"+fixed+"abc",r));
        reject(()->receive(status+chunk+"4\r\nabcd\r\n0\r\n\r\n",r));
        reject(()->receive(status+chunk+"3\r\nabc\r\n",r));
        reject(()->receive(status+chunk+"3\r\nabc\r\n0\r\nTrailer: unknown\r\n\r\n",r));
        reject(()->receive(status+chunk+"2\r\nab\r\n2\r\ncd\r\n0\r\n\r\n",r));
        reject(()->receive(status+chunk+"8001\r\n",null));
        reject(()->receive(status+chunk+"Z\r\nabc\r\n0\r\n\r\n",r));
        reject(()->receive(status+chunk+"3\r\nab",r));
        reject(()->receive(status+chunk+"3\r\nabc0\r\n\r\n",r));
        reject(()->receive(status+chunk+"3\r\nabc\r\n0\r\n",r));
        reject(()->receive(status+"X: "+"a".repeat(5000)+"\r\n"+fixed+"abc",r));
        reject(()->receive(status+"X: a\r\n".repeat(3000)+fixed+"abc",r));
        reject(()->receive(status+"\r\nabc",r));
        for(int code:new int[]{206,301,302,303,307,308,400,404,502})
            reject(()->receive("HTTP/1.1 "+code+" Redirect\r\nLocation: https://example.invalid/\r\n"+fixed+"abc",r));
    }
    public static void main(String[] args) throws Exception {
        privateFeedTests();
        UpdateRelease r = change(4,HASH.toUpperCase());
        assertTrue(r.apk.equals(URI.create("https://example.invalid/release/Satranc-Okur-5.apk")));
        assertTrue(r.code == 5 && r.version.equals("0.4.0") && r.size == 3 && r.digest.equals(HASH));
        assertTrue(change(3,"https://cdn.example.invalid/apks/5.apk").apk.getHost().equals("cdn.example.invalid"));
        for (String address : new String[]{"http://example.invalid","file:///tmp/test","https:user", "https://user:pw@host.com/file","https://host.com/file#a","https://host.com:0/a","https://host.com:65536/a","https://host.com/"+"a".repeat(4096)})
            reject(()->UpdateRelease.secure(URI.create(address)));
        reject(()->change(0,"app.satrancvs.oku"));
        reject(()->change(1,5.0));
        reject(()->change(1,0));
        reject(()->change(1,-1));
        reject(()->change(1,"5"));
        reject(()->change(2," 0.4"));
        reject(()->change(2,"<invalid>"));
        reject(()->change(3,"http://site.invalid/5.apk"));
        reject(()->change(3,""));
        reject(()->change(3,null));
        reject(()->change(4,HASH.substring(1)));
        reject(()->change(4,"z"+HASH.substring(1)));
        reject(()->change(5,0L));
        reject(()->change(5,-1));
        reject(()->change(5,UpdateRelease.MAX_APK+1L));
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        UpdateRelease.transfer(new ByteArrayInputStream(ABC), output, r,System.nanoTime());
        assertTrue(Arrays.equals(ABC,output.toByteArray()));
        reject(()->transfer(r,new byte[]{'A','b','c'}));
        reject(()->transfer(r,new byte[]{'a','b'}));
        reject(()->transfer(r,new byte[]{'a','b','c',0}));
        reject(()->transfer(null,new byte[32769]));
        Thread.currentThread().interrupt();
        reject(()->transfer(r,ABC));
        Thread.interrupted();
        reject(()->UpdateRelease.transfer(new ByteArrayInputStream(ABC), null, r,System.nanoTime()-121000000000L));
        URL.setURLStreamHandlerFactory(proto -> new URLStreamHandler() {
            public URLConnection openConnection(URL url) {
                if(!"https".equals(proto)) throw new AssertionError();
                return new Fake(url);
            }
        });
        body = ABC;
        status = 200;
        assertTrue(UpdateRelease.manifest(FEED).equals("abc"));
        length=32800;
        reject(()->UpdateRelease.manifest(FEED));
        length=-1;
        status=500;
        reject(()->UpdateRelease.manifest(FEED));
        status=307;
        location="http://external.invalid/updates";
        reject(()->UpdateRelease.manifest(FEED));
        location=null;
        reject(()->UpdateRelease.manifest(FEED));
        location="loop";
        calls=0;
        reject(()->UpdateRelease.manifest(FEED));
        assertTrue(calls==5);
        File dest=File.createTempFile("verified", ".apk");
        try {
            status = 200;
            body = Files.readAllBytes(Paths.get(args[0]));
            UpdateRelease full = new UpdateRelease(ID, FEED, ID, 5, "0.4.0", "5.apk", args[1], body.length);
            full.download(dest);
            assertTrue(Arrays.equals(Files.readAllBytes(dest.toPath()),body));
            UpdateRelease local = new UpdateRelease(ID,PRIVATE,ID,9,"0.7.0","Satranc-Okur-9.apk",args[1],body.length);
            byte[] head = ("HTTP/1.1 200 OK\r\nContent-Type: application/octet-stream\r\n"
                    + "Content-Length: " + body.length + "\r\n\r\n").getBytes("US-ASCII");
            try (InputStream in = new SequenceInputStream(new ByteArrayInputStream(head),new ByteArrayInputStream(body))) {
                PrivateFeed.response(in,null,local,System.nanoTime());
                count++;
            }
            body[body.length-1]^=1;
            reject(()->full.download(dest));
        } finally {dest.delete();}
        System.out.println(count+" offline checks passed");
    }
}
