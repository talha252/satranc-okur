"""Local Linux preview only. No external network access or service installation."""
import asyncio,base64,importlib.util,os,secrets,sys
from pathlib import Path
import uvicorn
from fastapi import Response
root=Path(__file__).resolve().parent
sys.path.insert(0,str(root/'studio'))
password=secrets.token_urlsafe(16)
async def run(role,port):
    os.environ.update(STUDIO_ROLE=role, STUDIO_OWNER="local-editor",STUDIO_DATA=str(root/'local-data'),
      STUDIO_ORIGIN=f'http://127.0.0.1:{port}',REVIEW_URL="http://127.0.0.1:8071/")
    spec=importlib.util.spec_from_file_location('local_'+role,root/'studio/app.py')
    module=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    @module.app.middleware('http')
    async def local(req,call_next):
        if req.headers.get('host')!=f'127.0.0.1:{port}':
            return Response(status_code=403)
        if role=='admin':
            auth="Basic "+base64.b64encode(("admin:"+password).encode()).decode()
            if not secrets.compare_digest(req.headers.get("authorization","").encode(),auth.encode()):
                return Response(status_code=401,headers={"WWW-Authenticate":'Basic realm="Studio local"'})
            req.scope["headers"]=[(k,v) for k,v in req.scope["headers"] if k!=b'tailscale-user-login']+[(b'tailscale-user-login',b'local-editor')]
        return await call_next(req)
    server=uvicorn.Server(uvicorn.Config(module.app,host='127.0.0.1',port=port,access_log=False,proxy_headers=False))
    await server.serve()
async def main():
    print('Local preview only. Open http://127.0.0.1:8070/ and use admin with this single-run password',password,flush=True)
    print('Reviewer sign-in at http://127.0.0.1:8071/')
    await asyncio.gather(run("admin",8070),run("review",8071))
if __name__=='__main__':asyncio.run(main())
