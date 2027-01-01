(() => {
  'use strict';
  const script = document.currentScript;
  const APP = script?.dataset.app || 'habits';
  const URL = 'https://mxnurupkujlsaqgnkrwc.supabase.co';
  const KEY = 'sb_publishable_MPsc3GRRH4-xqGn3hlM6Ig_FhbEnN_p';
  const LABEL = { lvt: 'LV Tracker', habits: 'Habits OS', body: 'BodyTrack' };
  if (!window.supabase?.createClient) { console.error('Supabase SDK não carregou.'); return; }
  const db = window.supabase.createClient(URL, KEY);
  let user = null, busy = false, applying = false, timer = 0, lastRevision = {}, channel = null;
  const ownKey = k => APP === 'lvt' ? (k.startsWith('lvt_') || /^(draft_|warm_|session_)/.test(k) || ['current','day','settings'].includes(k)) :
    APP === 'habits' ? ['habit-os-v3','habit-os-data-v1'].includes(k) :
    k === 'bodytrack:v1';
  const lvtKey = k => k.startsWith('lvt_') || /^(draft_|warm_|session_)/.test(k) || ['current','day','settings'].includes(k);
  function snapshot(test) {
    const out = {};
    for (let i=0;i<localStorage.length;i++) { const k=localStorage.key(i); if (k && test(k)) out[k]=localStorage.getItem(k); }
    return out;
  }
  function applyPayload(payload, test) {
    if (!payload || typeof payload !== 'object') return;
    applying = true;
    try {
      Object.entries(payload).forEach(([k,v]) => { if (test(k) && typeof v === 'string') localStorage.setItem(k,v); });
    } finally { applying = false; }
  }
  async function saveOwn() {
    if (!user || busy) return;
    const payload = snapshot(ownKey);
    if (!Object.keys(payload).length) return;
    busy = true;
    try {
      const { data: old } = await db.from('app_sync_data').select('revision').eq('user_id',user.id).eq('app_id',APP).maybeSingle();
      const { error } = await db.from('app_sync_data').upsert({ user_id:user.id, app_id:APP, payload, revision:(old?.revision||0)+1, updated_at:new Date().toISOString() }, { onConflict:'user_id,app_id' });
      if (error) throw error;
      lastRevision[APP]=(old?.revision||0)+1;
      status('Sincronizado agora · '+new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}));
    } catch(e) { status('Falha na sincronização: '+(e.message||'verifique sua conexão')); console.error(e); }
    finally { busy=false; }
  }
  function schedule() { if (!user || applying) return; clearTimeout(timer); timer=setTimeout(saveOwn,900); }
  async function pullAll(initial=false) {
    if (!user || busy) return;
    busy=true;
    try {
      const { data, error } = await db.from('app_sync_data').select('app_id,payload,revision,updated_at').eq('user_id',user.id);
      if (error) throw error;
      const rows=data||[];
      const own=rows.find(x=>x.app_id===APP);
      if (own) {
        const before=JSON.stringify(snapshot(ownKey));
        applyPayload(own.payload,ownKey);
        const after=JSON.stringify(snapshot(ownKey));
        lastRevision[APP]=own.revision;
        if (before!==after) setTimeout(()=>location.reload(),250);
      } else {
        const local=snapshot(ownKey);
        if (Object.keys(local).length) {
          busy=false;
          await saveOwn();
          busy=true;
        }
      }
      const lvt=rows.find(x=>x.app_id==='lvt');
      if (lvt && APP!=='lvt') {
        const lvtChanged=lastRevision.lvt!==lvt.revision;
        applyPayload(lvt.payload,lvtKey);
        lastRevision.lvt=lvt.revision;
        if(lvtChanged){
          window.dispatchEvent(new StorageEvent('storage',{key:'lvt_logs',newValue:localStorage.getItem('lvt_logs')}));
          window.dispatchEvent(new StorageEvent('storage',{key:'lvt_bodylog',newValue:localStorage.getItem('lvt_bodylog')}));
          window.dispatchEvent(new StorageEvent('storage',{key:'lvt_plan_v2',newValue:localStorage.getItem('lvt_plan_v2')}));
          window.dispatchEvent(new Event('appcloud:lvt-updated'));
        }
      }
      status('Conta conectada · '+user.email);
    } catch(e) { status('Erro ao buscar dados: '+(e.message||'')); console.error(e); }
    finally { busy=false; }
  }
  function status(s) { const el=document.getElementById('appcloud-status'); if(el) el.textContent=s; }
  function openPanel() { const p=document.getElementById('appcloud-panel'); if(p) p.hidden=!p.hidden; }
  function mount() {
    if(document.getElementById('appcloud-root')) return;
    const root=document.createElement('div'); root.id='appcloud-root';
    root.innerHTML='<style>#appcloud-root{position:fixed;right:14px;top:70px;z-index:99999;font:14px system-ui;color:#f5f5f5}#appcloud-trigger{border:1px solid #777;background:#20251f;color:#fff;border-radius:999px;padding:9px 13px;box-shadow:0 4px 18px #0004;cursor:pointer}#appcloud-panel{position:absolute;right:0;top:46px;width:min(320px,calc(100vw - 28px));background:#1d211d;border:1px solid #596057;border-radius:15px;padding:16px;box-shadow:0 12px 35px #0008}#appcloud-panel[hidden]{display:none}#appcloud-panel h3{margin:0 0 6px;font-size:16px}#appcloud-panel p{font-size:12px;line-height:1.4;color:#c5c9c3}#appcloud-panel input{box-sizing:border-box;width:100%;margin:5px 0;padding:11px;border-radius:8px;border:1px solid #687067;background:#101410;color:#fff}#appcloud-panel button{border:0;border-radius:8px;padding:10px 12px;margin:5px 4px 0 0;background:#d5a34b;color:#171710;font-weight:650;cursor:pointer}#appcloud-panel button.secondary{background:#394139;color:#fff}#appcloud-status{display:block;margin-top:10px;font-size:12px;color:#d8dfd3}#appcloud-actions{display:flex;flex-wrap:wrap}</style><button id="appcloud-trigger" type="button">☁ Conta</button><section id="appcloud-panel" hidden><h3>Sincronização na nuvem</h3><p>Use o mesmo e-mail e senha no Habits OS, LV Tracker e BodyTrack.</p><div id="appcloud-auth"><input id="appcloud-email" type="email" autocomplete="email" placeholder="Seu e-mail"><input id="appcloud-password" type="password" autocomplete="current-password" placeholder="Senha (mín. 8 caracteres)"><div id="appcloud-actions"><button id="appcloud-login">Entrar</button><button class="secondary" id="appcloud-register">Criar conta</button></div></div><div id="appcloud-user" hidden><p id="appcloud-email-label"></p><button id="appcloud-sync">Sincronizar agora</button><button class="secondary" id="appcloud-logout">Sair</button></div><span id="appcloud-status">Não conectado. Seus dados locais continuam funcionando.</span></section>';
    document.body.appendChild(root);
    updateAuthUI();
    document.getElementById('appcloud-trigger').onclick=openPanel;
    document.getElementById('appcloud-login').onclick=async()=>{const email=document.getElementById('appcloud-email').value.trim(),password=document.getElementById('appcloud-password').value;if(!email||!password){status('Informe e-mail e senha.');return}status('Entrando…');const {error}=await db.auth.signInWithPassword({email,password});if(error)status(error.message);};
    document.getElementById('appcloud-register').onclick=async()=>{const email=document.getElementById('appcloud-email').value.trim(),password=document.getElementById('appcloud-password').value;if(!email||password.length<8){status('Informe e-mail e senha com pelo menos 8 caracteres.');return}status('Criando conta…');const {data,error}=await db.auth.signUp({email,password});if(error)status(error.message);else if(!data.session)status('Conta criada. Confirme o e-mail recebido e depois entre.');else status('Conta criada!');};
    document.getElementById('appcloud-sync').onclick=()=>pullAll(false);
    document.getElementById('appcloud-logout').onclick=()=>db.auth.signOut();
  }
  function updateAuthUI() {
    const signed=!!user, a=document.getElementById('appcloud-auth'), u=document.getElementById('appcloud-user');
    if(a)a.hidden=signed;if(u)u.hidden=!signed;
    const label=document.getElementById('appcloud-email-label');if(label)label.textContent=user?.email||'';
    const trigger=document.getElementById('appcloud-trigger');if(trigger)trigger.textContent=signed?'☁ Conectado':'☁ Conta';
  }
  const originalSet=Storage.prototype.setItem;
  Storage.prototype.setItem=function(k,v){originalSet.call(this,k,v);if(this===localStorage&&ownKey(String(k)))schedule();};
  const originalRemove=Storage.prototype.removeItem;
  Storage.prototype.removeItem=function(k){originalRemove.call(this,k);if(this===localStorage&&ownKey(String(k)))schedule();};
  db.auth.onAuthStateChange((_event,session)=>{user=session?.user||null;updateAuthUI();if(user)setTimeout(()=>pullAll(true),0);});
  document.addEventListener('DOMContentLoaded',mount);
  if(document.readyState!=='loading')mount();
  window.addEventListener('focus',()=>{if(user)pullAll(false)});
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&user)pullAll(false)});
  setInterval(()=>{if(user&&document.visibilityState==='visible')pullAll(false)},30000);
  window.AppCloud={sync:pullAll,user:()=>user,app:APP};
})();