/* Pantry Packers card data interface. No service-role key may run in the browser. */
(function () {
  'use strict';
  const config = window.PP_CONFIG || {};
  const configured = !!(config.supabaseUrl && config.supabasePublishableKey);
  const localPreview = location.protocol === 'file:' || ['localhost','127.0.0.1'].includes(location.hostname);
  const isDemo = !configured && localPreview;
  const key = 'pantry-packers-demo-cards-2026-v1';
  let demoCache;
  let clientPromise;
  const clone = v => JSON.parse(JSON.stringify(v));
  const toError = error => { if (error) throw new Error(error.message || String(error)); };
  const readDemo = () => {
    if (demoCache) return demoCache;
    try { const value = localStorage.getItem(key); if (value) demoCache = JSON.parse(value); } catch (_) { /* file:// may restrict storage */ }
    if (!Array.isArray(demoCache)) demoCache = clone(window.PP_DEMO_CARDS || []);
    return demoCache;
  };
  const saveDemo = () => {
    try { localStorage.setItem(key, JSON.stringify(readDemo())); }
    catch (_) { /* in-memory demo still works for this session */ }
  };
  async function client() {
    if (isDemo) return null;
    if (!configured) throw new Error('Production database configuration is missing. This website is not live.');
    if (!clientPromise) clientPromise = new Promise((resolve, reject) => {
      if (window.supabase?.createClient) return resolve(window.supabase.createClient(config.supabaseUrl, config.supabasePublishableKey));
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0';
      script.onload = () => window.supabase?.createClient ? resolve(window.supabase.createClient(config.supabaseUrl, config.supabasePublishableKey)) : reject(new Error('Could not load Supabase'));
      script.onerror = () => reject(new Error('Could not connect to the authentication service'));
      document.head.appendChild(script);
    });
    return clientPromise;
  }
  async function session() {
    if (isDemo) return {user:{email:'preview@local.invalid'},demo:true};
    const db = await client();
    const {data,error} = await db.auth.getUser();
    if (error || !data.user) return null;
    return {user:data.user,demo:false};
  }
  async function isAdmin() {
    if (isDemo) return true;
    const db = await client();
    const {data,error} = await db.rpc('is_admin');
    toError(error);
    return data === true;
  }
  async function signInWithGoogle(redirectTo) {
    const db = await client();
    // Only return to the correct editor page on this site. No external redirects.
    const target = new URL(redirectTo || location.href, location.href);
    if (target.origin !== location.origin || !/\/(?:admin|me)\.html$/.test(target.pathname)) {
      throw new Error('Invalid sign-in destination');
    }
    if (location.protocol !== 'https:' && !['localhost','127.0.0.1'].includes(location.hostname)) {
      throw new Error('Google sign-in requires HTTPS');
    }
    const {error} = await db.auth.signInWithOAuth({
      provider:'google',
      options:{redirectTo:target.origin + target.pathname}
    });
    toError(error);
  }
  async function sendAdminCode(email) {
    const db = await client();
    const {error} = await db.auth.signInWithOtp({email});
    toError(error);
  }
  async function verifyAdminCode(email, token) {
    const db = await client();
    const {error} = await db.auth.verifyOtp({email, token, type:'email'});
    toError(error);
  }
  async function signOut() {
    if (isDemo) return;
    const db = await client();
    const {error} = await db.auth.signOut(); toError(error);
  }
  async function listCards(adminView) {
    if (isDemo) return clone(readDemo());
    const db = await client();
    const response = adminView ? db.from('cards').select('*').order('display_name') : db.rpc('my_editable_cards');
    const {data,error} = await response; toError(error); return data || [];
  }
  async function getPublicCard(slug) {
    if (isDemo) return clone(readDemo().find(c => c.slug === slug && c.published) || null);
    const db = await client();
    const {data,error} = await db.from('cards').select('*').eq('slug',slug).eq('published',true).maybeSingle();
    toError(error); return data;
  }
  async function saveCard(draft) {
    if (isDemo) {
      const list = readDemo(); const index = list.findIndex(c => c.id === draft.id);
      if (index === -1) throw new Error('Card not found');
      list[index] = {...list[index],...clone(draft),published:list[index].published,slug:list[index].slug};
      saveDemo(); return clone(list[index]);
    }
    const db = await client();
    const {error} = await db.rpc('save_card', {
      p_card_id:draft.id, p_display_name:draft.display_name, p_job_title:draft.job_title,
      p_public_email:draft.public_email, p_phones:draft.phones,
      p_website:draft.website, p_photo_path:draft.photo_path || null
    }); toError(error);
    const {data,error:readError} = await db.from('cards').select('*').eq('id',draft.id).single();
    toError(readError); return data;
  }
  async function addCard(input) {
    if (isDemo) {
      const list=readDemo();
      if (list.some(c=>c.slug===input.slug)) throw new Error('This URL slug is already used');
      const card={editor_email:input.login_email,id:'demo-'+Date.now(),slug:input.slug,display_name:input.display_name,job_title:input.job_title||'',public_email:input.public_email||'',website:input.website||'https://pantrypackers.org/',phones:[],photo_path:null,published:false};
      list.push(card);saveDemo();return clone(card);
    }
    const db=await client();
    const {data,error}=await db.rpc('admin_add_card',{p_slug:input.slug,p_display_name:input.display_name,p_login_email:input.login_email,p_public_email:input.public_email,p_job_title:input.job_title||''});
    toError(error); const {data:rows,error:readError}=await db.from('cards').select('*').eq('id',data).single();
    toError(readError);return rows;
  }

  async function getEditorEmail(cardId) {
    if(isDemo) return readDemo().find(c=>c.id===cardId)?.editor_email || readDemo().find(c=>c.id===cardId)?.public_email || '';
    const db=await client(); const {data,error}=await db.rpc('admin_get_editor_email',{p_card_id:cardId});toError(error);return data||'';
  }
  async function setEditorEmail(cardId,email) {
    if(isDemo){const card=readDemo().find(c=>c.id===cardId);if(!card)throw new Error('Card not found');card.editor_email=email;saveDemo();return;}
    const db=await client();const {error}=await db.rpc('admin_set_editor',{p_card_id:cardId,p_login_email:email});toError(error);
  }
  async function setPublished(cardId,published) {
    if(isDemo) {const card=readDemo().find(c=>c.id===cardId);if(!card)throw new Error('Card not found');card.published=!!published;saveDemo();return;}
    const db=await client();const {error}=await db.rpc('admin_set_published',{p_card_id:cardId,p_published:!!published});toError(error);
  }
  async function photoUrl(card) {
    if (card?.photo_preview) return card.photo_preview;
    if (!card?.photo_path) return '';
    if (card.photo_path.startsWith('data:')) return card.photo_path;
    if (isDemo) return card.photo_path;
    // Draft photos live in a private bucket; signed links are valid for one hour.
    const db=await client();
    const {data,error}=await db.storage.from('contact-photos').createSignedUrl(card.photo_path,3600);
    toError(error);
    return data?.signedUrl || '';
  }
  async function imageToJpeg(file) {
    if(!file.type.startsWith('image/')) throw new Error('Choose an image');
    if(file.size>8*1024*1024) throw new Error('The image must be smaller than 8 MB');
    const url=URL.createObjectURL(file);
    try {
      const picture=new Image();
      await new Promise((resolve,reject)=>{picture.onload=resolve;picture.onerror=()=>reject(new Error('Cannot read image'));picture.src=url;});
      const scale=Math.min(1,900/Math.max(picture.naturalWidth,picture.naturalHeight));
      const canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(picture.naturalWidth*scale));canvas.height=Math.max(1,Math.round(picture.naturalHeight*scale));
      const ctx=canvas.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(picture,0,0,canvas.width,canvas.height);
      return await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.86));
    } finally {URL.revokeObjectURL(url);}
  }
  // Process in memory first. Selecting a photo must never modify the published image.
  async function preparePhoto(file) {
    const blob=await imageToJpeg(file);
    if(!blob) throw new Error('Could not process image');
    const previewUrl=await new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(reader.result);
      reader.onerror=()=>reject(new Error('Cannot preview image'));
      reader.readAsDataURL(blob);
    });
    return {blob,previewUrl};
  }
  // A fresh URL per saved version prevents an existing published photo from
  // being overwritten before Save Changes succeeds, and avoids stale CDN images.
  async function uploadPreparedPhoto(card,prepared) {
    if(!prepared?.blob || !prepared?.previewUrl)throw new Error('No photo is ready to upload');
    if(isDemo)return prepared.previewUrl;
    const db=await client();
    const bytes=new Uint8Array(8);
    crypto.getRandomValues(bytes);
    const suffix=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
    const path=`${card.id}/avatar-${Date.now()}-${suffix}.jpg`;
    const {error}=await db.storage.from('contact-photos').upload(path,prepared.blob,{contentType:'image/jpeg',upsert:false,cacheControl:'60'});
    toError(error);return path;
  }
  // Only call this for old photos after the card is saved without that photo,
  // or for a newly uploaded image if saving its database reference failed.
  async function deletePhoto(path) {
    if(!path || isDemo)return;
    const db=await client();
    const {error}=await db.storage.from('contact-photos').remove([path]);
    toError(error);
  }
  window.PPBackend={isDemo,client,session,isAdmin,sendAdminCode,verifyAdminCode,signInWithGoogle,signOut,listCards,getPublicCard,saveCard,addCard,setPublished,getEditorEmail,setEditorEmail,photoUrl,preparePhoto,uploadPreparedPhoto,deletePhoto};
})();
