'use strict';
// The build injects a list of public files plus a content-based version.
// Never cache arbitrary navigations, user data, queries or cross-origin requests.
const scope = self.registration.scope;
const prefix = 'guanyi-static:' + encodeURIComponent(scope) + ':';
const version = prefix + '__GUANYI_VERSION__';
const assets = new Map(__GUANYI_FILES__.map(([path,hash])=>[new URL(path,scope).href,hash]));
const home = new URL('index.html',scope).href;

self.addEventListener('install', event=>{
  event.waitUntil((async()=>{
    const cache = await caches.open(version);
    try {
      await cache.addAll(Array.from(assets,([url,integrity])=>new Request(url,{cache:'reload',integrity,credentials:'omit'})));
    } catch (error) {
      await caches.delete(version);
      throw error;
    }
  })());
});

self.addEventListener('activate', event=>{
  // Let existing readers finish first. No forced refresh or skipWaiting.
  event.waitUntil((async()=>{
    for(const name of await caches.keys()){
      if (name.startsWith(prefix) && name!==version) await caches.delete(name);
    }
  })());
});

self.addEventListener('fetch', event=>{
  const req=event.request;
  if(req.method!=='GET'||req.headers.has('range')) return;
  const url=new URL(req.url);
  url.hash='';
  if(url.href===scope) url.href=home;
  if(!assets.has(url.href)) return;
  event.respondWith((async()=>{
    try {
      const cache=await caches.open(version);
      const cached=await cache.match(url.href);
      if(cached) return cached;
    } catch { /* Browsers may revoke storage at any time. */ }
    return fetch(req);
  })());
});
