/* Two UIs, one guarded data layer: /admin.html for admins; /me.html for employees. */
(function () {
  'use strict';
  const $=id=>document.getElementById(id);
  const api=window.PPBackend;
  const adminPage=document.body.dataset.mode==='admin';
  if (adminPage && window.self !== window.top) return;
  let cards=[]; let current=null; let draft=null; let previewLoaded=false;let lastPreviewFit=null;
  let pendingPhoto=null; // Encoded preview + compressed JPEG; stays local until Save Changes.
  let photoRequestId=0;
  let avatarRequestId=0;
  let saving=false;
  const clean=s=>String(s||'').trim();
  const getInitials=s=>{const parts=clean(s).replace(/\([^)]*\)/g,'').split(/\s+/).filter(v=>v&&!/^(rabbi|dr\.?|mr\.?|mrs\.?|ms\.?)$/i.test(v));return ((parts[0]||'P')[0]+(parts.at(-1)||'P')[0]).toUpperCase();};
  const toCard=card=>({id:card.slug,name:card.display_name,title:card.job_title,email:card.public_email,
    phones:card.phones||[],qrUrl:card.website||'https://pantrypackers.org/',photo_path:card.photo_path,photo_url:card.photo_preview||''});
  const setMessage=(text,kind='')=>{const el=$('save-message');el.textContent=text;el.style.color=kind==='error'?'#b0443b':kind==='success'?'#24724e':'';};
  const create=(tag,className,text)=>{const el=document.createElement(tag);if(className)el.className=className;if(text!==undefined)el.textContent=text;return el;};
  function renderSidebar(){
    $('employee-count').textContent=String(cards.length);
    const box=$('employee-list');box.replaceChildren();
    const q=clean($('search').value).toLowerCase();
    cards.filter(c=>(c.display_name+' '+c.job_title+' '+c.slug).toLowerCase().includes(q)).forEach(c=>{
      const btn=create('button','employee-item'+(c.id===current?.id?' selected':''));btn.type='button';
      const avatar=create('span','item-avatar',getInitials(c.display_name));
      const content=create('span','item-copy');content.append(create('strong','',c.display_name),create('small','',c.job_title||'No job title'));
      const dot=create('span','dot'+(c.published?' published':''));dot.setAttribute('aria-label',c.published?'Published':'Draft');
      btn.append(avatar,content,dot);btn.addEventListener('click',()=>selectCard(c.id));box.append(btn);
    });
  }
  function formatPhone(value) {
    const original = clean(value);
    if (!/^\+?[\d ().-]+$/.test(original)) return original;
    let digits = original.replace(/\D/g, '');
    const international = original.startsWith('+') || digits.startsWith('00');
    if (!original.startsWith('+') && digits.startsWith('00')) digits = digits.slice(2);
    if (!international && digits.startsWith('0')) digits = '972' + digits.slice(1);
    if (!international && /^[2-9]\d{9}$/.test(digits)) digits = '1' + digits;
    const us = digits.match(/^1(\d{3})(\d{3})(\d{4})$/);
    if (us) return '+1 ' + us.slice(1).join(' ');
    const israel = digits.match(/^972([57]\d|[23489])(\d{3})(\d{4})$/);
    if (israel) return '+972 ' + israel.slice(1).join(' ');
    return original;
  }
  function drawPhones(){
    const box=$('phone-list');box.replaceChildren();
    (draft.phones||[]).forEach((phone,index)=>{
      const row=create('div','phone-input-row');
      const number=create('input');number.type='tel';number.value=formatPhone(phone.number);number.maxLength=40;number.placeholder='Phone number';number.setAttribute('aria-label','Phone '+(index+1));
      const label=create('select');label.setAttribute('aria-label','Phone type '+(index+1));
      [['','No label'],['Israel','Israel'],['Int','Int'],['Cell','Cell'],['Direct','Direct'],['WhatsApp','WhatsApp']].forEach(([value,text])=>{
        const opt=create('option','',text);opt.value=value;label.append(opt);
      });
      // Allow existing custom labels without data loss.
      if(phone.label&&!Array.from(label.options).some(o=>o.value===phone.label)){const extra=create('option','',phone.label);extra.value=phone.label;label.append(extra);}
      label.value=phone.label||'';
      number.addEventListener('input',()=>{draft.phones[index].number=formatPhone(number.value);updatePreview();});
      number.addEventListener('blur',()=>{number.value=formatPhone(number.value);});
      label.addEventListener('change',()=>{draft.phones[index].label=label.value||undefined;draft.phones[index].type=label.value==='WhatsApp'?'whatsapp':undefined;updatePreview();});
      const remove=create('button','remove-phone','×');remove.type='button';remove.title='Remove number';remove.setAttribute('aria-label','Remove phone '+(index+1));
      remove.addEventListener('click',()=>{draft.phones.splice(index,1);drawPhones();updatePreview();});
      row.append(number,label,remove);box.append(row);
    });
  }
  async function updateAvatar(){
    const avatar=$('photo-avatar');avatar.replaceChildren();
    if(!draft)return;
    const target=draft;
    const request=++avatarRequestId;
    const hasPhoto=Boolean(target.photo_preview || target.photo_path);
    $('remove-photo').hidden=!hasPhoto;
    $('upload-photo-label').textContent=hasPhoto?'Change photo':'Upload photo';
    // Show initials immediately while a previous photo URL is resolving.
    avatar.textContent=getInitials(target.display_name);
    if(!hasPhoto)return;
    try{
      const url=await api.photoUrl(target);
      if(!url||draft!==target||request!==avatarRequestId)return;
      const image=create('img');image.src=url;image.alt='Contact photo';
      image.onerror=()=>{if(draft===target&&request===avatarRequestId)avatar.textContent=getInitials(target.display_name);};
      avatar.replaceChildren(image);
    }catch(error){
      if(draft===target&&request===avatarRequestId)avatar.textContent=getInitials(target.display_name);
    }
  }
  function updatePreview(){
    if(!draft) return;
    $('page-title').textContent=adminPage?'Employee cards':'My business card';
    $('status-pill').textContent=draft.published?'Published':'Draft';
    $('status-pill').classList.toggle('published',!!draft.published);
    $('publish-toggle').textContent=draft.published?'Unpublish card':'Publish card';
    $('view-public').disabled=!draft.published;
    $('copy-link').disabled=!draft.published;
    const targetOrigin = location.protocol === 'file:' ? '*' : location.origin;
    if(previewLoaded) $('card-preview').contentWindow?.postMessage({type:'PP_CARD_PREVIEW',card:toCard(draft)},targetOrigin);
  }
  async function selectCard(id){
    const found=cards.find(c=>c.id===id);if(!found)return;
    current=found;draft=JSON.parse(JSON.stringify(found));lastPreviewFit=null;
    photoRequestId++;pendingPhoto=null;
    // A stored image is never itself an unsaved preview.
    draft.photo_preview='';
    $('display-name').value=draft.display_name||'';
    $('job-title').value=draft.job_title||'';
    $('public-email').value=draft.public_email||'';
    $('website').value=draft.website||'';
    drawPhones();setMessage('');renderSidebar();updatePreview();await updateAvatar();
    if(adminPage){const selectedId=found.id;try{const email=await api.getEditorEmail(found.id);if(current?.id===selectedId)$('editor-login-email').value=email;}catch(error){setMessage(error.message,'error');}}
  }
  function syncDraft(){
    if(!draft)return;
    draft.display_name=$('display-name').value;
    draft.job_title=$('job-title').value;
    draft.public_email=$('public-email').value;
    draft.website=$('website').value;
    updatePreview();updateAvatar();
  }
  function publishedUrl(){
    if (location.hostname === 'contact.pantrypackers.org') return new URL('/'+encodeURIComponent(draft.slug)+'/', location.origin).href;
    const u=new URL('index.html',window.location.href);u.searchParams.set('employee',draft.slug);u.searchParams.delete('preview');return u.href;
  }
  async function openWorkspace(){
    if(!adminPage){$('page-eyebrow').textContent='MY CARD';$('add-employee').hidden=true;document.querySelector('.sidebar').hidden=true;}
    const session=await api.session();
    if(!session){$('login-gate').hidden=false;$('workspace').hidden=true;return;}
    if(adminPage&&!(await api.isAdmin())){
      $('login-gate').hidden=false;$('gate-title').textContent='Administrator access required';
      $('login-message').textContent='This account is signed in but has not been granted administrator access. Ask the project owner to add you to app_admins.';
      $('workspace').hidden=true;return;
    }
    $('login-gate').hidden=true;$('workspace').hidden=false;
    if(api.isDemo){$('demo-banner').hidden=false;$('signed-in-as').textContent='Local preview';$('signout').hidden=true;}
    else $('signed-in-as').textContent=session.user?.email||'Signed in';
    cards=await api.listCards(adminPage);
    const preferred=window.location.hash.replace(/^#/,'');
    if(cards.length) await selectCard(cards.find(c=>c.slug===preferred)?.id||cards[0].id);
    else {$('editor-grid').hidden=true;$('empty-state').hidden=false;}
    renderSidebar();
  }
  $('card-preview').addEventListener('load',()=>{previewLoaded=true;updatePreview();});
  window.addEventListener('message',event=>{
    if(event.source!==$('card-preview').contentWindow||!event.data||event.data.type!=='PP_CARD_FIT')return;
    if(location.protocol!=='file:'&&event.origin!==location.origin)return;
    if(!draft||event.data.cardId!==draft.slug)return;
    lastPreviewFit=event.data.fit;
    if(lastPreviewFit==='overflow')setMessage('The content does not fit the card. Shorten the text before saving.','error');
  });
  ['display-name','job-title','public-email','website'].forEach(id=>$(id).addEventListener('input',syncDraft));
  $('search').addEventListener('input',renderSidebar);
  $('add-phone').addEventListener('click',()=>{if(!draft)return;if(draft.phones.length>=5){setMessage('Maximum five numbers per card','error');return;}
    draft.phones.push({number:''});drawPhones();updatePreview();});
  $('contact-photo').addEventListener('change',async e=>{
    const file=e.target.files?.[0];
    e.target.value='';
    if(!file||!draft||saving)return;
    const cardId=draft.id;
    const request=++photoRequestId;
    setMessage('Processing image…');
    try{
      const prepared=await api.preparePhoto(file);
      if(!draft||draft.id!==cardId||request!==photoRequestId)return;
      pendingPhoto=prepared;
      draft.photo_preview=prepared.previewUrl;
      // No upload to cloud storage until Save Changes is explicitly pressed.
      await updateAvatar();updatePreview();
      setMessage('Photo selected. You can remove it or save changes.','success');
    }catch(error){
      if(draft?.id===cardId&&request===photoRequestId)setMessage(error.message,'error');
    }
  });
  $('remove-photo').addEventListener('click',()=>{
    if(!draft||saving)return;
    photoRequestId++; // Cancel any image still being processed.
    pendingPhoto=null;
    draft.photo_path=null;
    draft.photo_preview='';
    $('contact-photo').value='';
    updateAvatar();updatePreview();
    setMessage('Photo removed from preview. Save changes to keep the initials avatar.','success');
  });
  $('edit-form').addEventListener('submit',async event=>{
    event.preventDefault();if(!draft)return;
    syncDraft();
    const name=clean(draft.display_name),url=clean(draft.website);
    if(!name){setMessage('Please enter a full name.','error');return;}
    try {if(!/^https?:\/\//i.test(url)||!new URL(url).hostname){setMessage('Please enter a valid http(s) website URL.','error');return;}}catch(_){setMessage('Please enter a valid website URL.','error');return;}
    if(lastPreviewFit==='overflow'){setMessage('The card text does not fit. Shorten a field before saving.','error');return;}
    draft.display_name=name;draft.website=url;
    draft.phones=draft.phones.filter(p=>clean(p.number)).map(p=>({number:formatPhone(p.number),...(p.label?{label:p.label}:{}),...(p.type==='whatsapp'?{type:'whatsapp'}:{})}));
    const button=$('save-changes');button.disabled=true;saving=true;
    $('remove-photo').disabled=true;
    $('contact-photo').disabled=true;
    setMessage('Saving…');
    const previousPath=current.photo_path;
    const prepared=pendingPhoto;
    let uploadedPath=null;
    let committed=false;
    try{
      if(prepared){
        uploadedPath=await api.uploadPreparedPhoto(draft,prepared);
        draft.photo_path=uploadedPath;
      }
      // Saving null removes the photo reference. The visible card and vCard
      // immediately revert to the initials-only version.
      draft.photo_preview='';
      const updated=await api.saveCard(draft);
      committed=true;
      cards=cards.map(c=>c.id===updated.id?updated:c);
      await selectCard(updated.id);
      // Clean up the old image only after the new database state is committed.
      let cleanupWarning=false;
      if(previousPath&&previousPath!==updated.photo_path){
        try{await api.deletePhoto(previousPath);}
        catch(error){cleanupWarning=true;console.warn('Old contact photo cleanup failed:',error);}
      }
      setMessage(cleanupWarning
        ? 'Changes saved. The previous photo could not be deleted from storage; ask an administrator to clean it up.'
        : 'Changes saved successfully.','success');
    }catch(error){
      // If the new upload succeeded but the card update failed, remove the
      // orphan new image. The previous published photo remains unchanged.
      if(uploadedPath&&!committed){
        try{await api.deletePhoto(uploadedPath);}
        catch(cleanupError){console.warn('Unsaved photo cleanup failed:',cleanupError);}
      }
      setMessage(error.message,'error');
    }finally{
      saving=false;button.disabled=false;
      $('remove-photo').disabled=false;$('contact-photo').disabled=false;
    }
  });
  $('view-public').addEventListener('click',()=>{if(draft?.published) window.open(publishedUrl(),'_blank','noopener');});
  $('copy-link').addEventListener('click',async()=>{
    if(!draft?.published)return;
    const url=publishedUrl();
    try{await navigator.clipboard.writeText(url);setMessage('Public link copied.','success');}
    catch(_){window.prompt('Copy the public card link:',url);}
  });
  $('publish-toggle').addEventListener('click',async()=>{
    if(!adminPage||!draft)return;
    const next=!draft.published;
    if(next&&!window.confirm('Publish this card to anyone with its link?'))return;
    try{await api.setPublished(draft.id,next);cards=await api.listCards(true);await selectCard(draft.id);setMessage(next?'Card published.':'Card is now private (unpublished).','success');}
    catch(error){setMessage(error.message,'error');}
  });
  $('add-employee').addEventListener('click',()=>{$('add-dialog').showModal();});
  $('close-dialog').addEventListener('click',()=>{$('add-dialog').close();});
  $('cancel-dialog').addEventListener('click',()=>{$('add-dialog').close();});
  $('add-form').addEventListener('submit',async e=>{
    e.preventDefault();const form=e.currentTarget;
    const input=Object.fromEntries(new FormData(form).entries());
    $('add-message').textContent='Creating draft…';
    try{const card=await api.addCard(input);cards=await api.listCards(true);$('add-dialog').close();form.reset();
      $('editor-grid').hidden=false;$('empty-state').hidden=true;await selectCard(card.id);setMessage('New draft created. Share the sign-in page with this employee.','success');}
    catch(error){$('add-message').textContent=error.message;}
  });
  if (adminPage) {
    const form = $('login-form');
    const email = $('admin-email');
    const submit = form.querySelector('button[type="submit"]');
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (submit.disabled) return;
      submit.disabled = true;
      const address = email.value.trim().toLowerCase();
      try {
        await api.sendAdminLink(address);
        $('login-message').textContent = 'Check your inbox and open the sign-in link to return to Card Studio.';
      } catch (error) {
        $('login-message').textContent = error.message;
      } finally {
        submit.disabled = false;
      }
    });
  } else $('login-form').addEventListener('submit',async event=>{
    event.preventDefault();
    const btn=$('login-form').querySelector('button[type="submit"]');
    btn.disabled=true;
    $('login-message').textContent='Redirecting to Google…';
    try{await api.signInWithGoogle(window.location.href);}
    catch(error){$('login-message').textContent=error.message;btn.disabled=false;}
  });
  const handleSignout=async()=>{await api.signOut();location.reload();};
  $('signout').addEventListener('click',handleSignout);
  $('employee-signout').addEventListener('click',handleSignout);
  if(!adminPage)$('employee-signout').hidden=false;
  $('save-editor-email').addEventListener('click',async()=>{
    if(!adminPage||!draft)return;const email=clean($('editor-login-email').value).toLowerCase();
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){setMessage('Enter a valid sign-in email.','error');return;}
    if(!window.confirm('Give editing access to '+email+' and revoke previous employee access?'))return;
    try{await api.setEditorEmail(draft.id,email);setMessage('Employee sign-in access updated.','success');}
    catch(error){setMessage(error.message,'error');}
  });
  if(!adminPage){$('publish-toggle').hidden=true;}
  openWorkspace().catch(error=>{
    $('workspace').hidden=true;$('login-gate').hidden=false;$('login-message').textContent=error.message;
  });
})();
