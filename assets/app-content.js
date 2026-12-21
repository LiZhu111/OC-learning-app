function examCatalogHasQuestions(){return Object.values(subjects).some(subject=>subject.skills.some(skill=>skill.questions.length>0));}
const chatMenuBeforeCustomCatalog=chatMenu;
chatMenu=function(showGreeting=true){
 if(activeExam==='oc')return chatMenuBeforeCustomCatalog(showGreeting);
 const exam=examProfiles.find(profile=>profile.id===activeExam),en=appLang==='en';
 if(!examCatalogHasQuestions()){
  if(showGreeting)bubble(en?'This exam profile is ready. Add its own question bank to begin.':'考试档案已建立。导入它自己的题库后就可以开始练习。');
  choices(en?[["Manage questions",'managequestions'],["Download a JSON example",'catalogtemplate'],['Import a question bank','importcatalog'],['Switch or add an exam','exams'],['Back to start','menu']]:[['管理题库','managequestions'],['下载题库 JSON 示例','catalogtemplate'],['导入题库','importcatalog'],['切换或添加考试','exams'],['回到开始','menu']]);return;
 }
 if(showGreeting)bubble(en?'What would you like to do?':'想先做什么？');
 const items=chatRole==='parent'?
  [[en?'Practise a subject':'选择科目开始练习','map'],[en?'Plan a practice task':'安排一项练习任务','assign'],[en?'Take a subject diagnostic':'诊断一个科目','diagnose'],[en?'View learning progress':'查看学习进度','progress'],[en?'Manage questions':'管理题库','managequestions'],[en?'Review question bank':'审核题目','reviewqueue'],[en?'Import or update question bank':'导入或更新题库','importcatalog'],[en?'Switch or add an exam':'切换或添加考试','exams'],[en?'Switch to student mode':'切换到学生模式','role','student']]:
  [[en?'Practise a subject':'选择科目开始练习','map'],[en?'Start a planned practice':'开始计划中的练习','startplan'],[en?'Create my own plan':'我想自己做计划','assign'],[en?'Review mistakes':'复习错题','mistakes'],[en?'Take a subject diagnostic':'诊断一个科目','diagnose'],[en?'View learning progress':'看看我的学习进度','progress'],[en?'Switch or add an exam':'切换或添加考试','exams'],[en?'Switch to parent mode':'切换到家长模式','role','parent']];
 choices(items);
};
const catalogUpload=document.createElement('input');catalogUpload.type='file';catalogUpload.accept='.json,application/json';catalogUpload.hidden=true;document.body.appendChild(catalogUpload);
const questionFileUpload=document.createElement('input');questionFileUpload.type='file';questionFileUpload.accept='.pdf,.doc,.docx,.png,.jpg,.jpeg,.webp,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/png,image/jpeg,image/webp';questionFileUpload.hidden=true;document.body.appendChild(questionFileUpload);
function downloadCatalogTemplate(){const profile=examProfiles.find(item=>item.id===activeExam),subjectNames=profile?.subjects?.length?profile.subjects:['我的科目'];const template={subjects:subjectNames.map((name,index)=>({name,icon:'📘',description:'',skills:[{name:'示例知识点',description:'',questions:[{level:0,difficulty:'基础',prompt:'请将这里替换成经过核对的中文题目。',options:['选项 A','选项 B','选项 C'],correct_index:0,hints:[],explanation:'请填写标准解析。',source:'题目来源',rights_status:'unknown'}]}]}))};const blob=new Blob([JSON.stringify(template,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=(profile?.id||'exam')+'-question-bank-template.json';link.click();URL.revokeObjectURL(url);bubble(appLang==='en'?'Template downloaded. Replace the sample text, save the JSON, then choose Import question bank.':'模板已下载。替换示例题和解析并保存 JSON 文件，再选择“导入题库”。');}
async function importExamCatalog(file){try{const content=await file.text(),payload=JSON.parse(content),response=await fetch('/api/exams/'+encodeURIComponent(activeExam)+'/catalog',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}),data=await response.json();if(!response.ok)throw new Error(data.error||'catalog import failed');await refreshExamWorkspace(activeExam);const profilesResponse=await fetch('/api/exams');if(profilesResponse.ok){const profiles=await profilesResponse.json();examProfiles=profiles.exams||examProfiles;localStorage.setItem('ocExamProfiles',JSON.stringify(examProfiles));}bubble(appLang==='en'?`Question bank saved (${data.questionCount} questions). New or changed questions are drafts for adult review.`:`题库已保存，共 ${data.questionCount} 道题；新增或修改的题目会标记为草稿，需由成人审核。`);chatMenu(false);}catch(error){bubble(appLang==='en'?'Could not import the question bank. Check the JSON format and required question fields.':'无法导入题库，请检查 JSON 格式和题目的必填字段。');}}
let questionManagerItems=[];
async function loadQuestionManager(){try{const response=await fetch('/api/exams/'+encodeURIComponent(activeExam)+'/questions');if(!response.ok)throw new Error('question list unavailable');const data=await response.json();questionManagerItems=data.questions||[];bubble(appLang==='en'?'Add a question or choose one to edit:':'可以新增题目，也可以选择已有题目编辑：');const items=[[appLang==='en'?'＋ Add a question':'＋ 新增题目','newquestion'],...questionManagerItems.map(item=>[`${item.subject} · ${item.skill} · ${appLang==='en'?'Question ':'第'}${item.level+1}${appLang==='en'?'':'题'} · ${item.review_status==='reviewed'?(appLang==='en'?'reviewed':'已审核'):(appLang==='en'?'draft':'草稿')}`,'editquestion',item.id]),[appLang==='en'?'Back':'返回','menu']];choices(items);}catch(error){bubble(appLang==='en'?'Could not load the question bank.':'暂时无法读取题库。');choices([[appLang==='en'?'Back to start':'回到开始','menu']]);}}
function openQuestionEditor(question=null){document.querySelectorAll('.chat-options,.question-editor').forEach(node=>node.remove());bubble(question?(appLang==='en'?'Edit question':'编辑题目'):(appLang==='en'?'Add a question':'新增题目'),'user');const profile=examProfiles.find(item=>item.id===activeExam),subjectNames=[...new Set([...(profile?.subjects||[]),...Object.values(subjects).map(item=>item.name)])],skillNames=[...new Set(Object.values(subjects).flatMap(subject=>subject.skills.map(skill=>skill.name)))],optionFields=Array.from({length:4},(_,index)=>`<label style="display:flex;gap:8px;align-items:center;margin:5px 0"><input type="radio" name="correct" value="${index}" ${(question?.correct_index??0)===index?'checked':''}><span>${String.fromCharCode(65+index)}</span><input name="option" value="${escapeHtml(question?.options?.[index]||'')}" placeholder="${appLang==='en'?'Option '+String.fromCharCode(65+index):'选项 '+String.fromCharCode(65+index)}" style="flex:1;min-width:0;padding:8px;border:1px solid var(--line);border-radius:8px"></label>`).join('');const form=document.createElement('form');form.className='chat-card question-editor';form.style.cssText='background:#fff;border:1px solid var(--line);box-shadow:var(--shadow);max-width:100%;';form.innerHTML=`<b>${appLang==='en'?'Question editor':'题目编辑器'}</b><label style="display:block;margin:10px 0">${appLang==='en'?'Subject':'科目'}<input name="subject_name" list="editorSubjects" required maxlength="80" value="${escapeHtml(question?.subject||'')}" style="display:block;width:100%;padding:9px;border:1px solid var(--line);border-radius:8px"><datalist id="editorSubjects">${subjectNames.map(name=>`<option value="${escapeHtml(name)}"></option>`).join('')}</datalist></label><label style="display:block;margin:10px 0">${appLang==='en'?'Skill':'知识点'}<input name="skill_name" list="editorSkills" required maxlength="100" value="${escapeHtml(question?.skill||'')}" style="display:block;width:100%;padding:9px;border:1px solid var(--line);border-radius:8px"><datalist id="editorSkills">${skillNames.map(name=>`<option value="${escapeHtml(name)}"></option>`).join('')}</datalist></label><label style="display:block;margin:10px 0">${appLang==='en'?'Level':'难度'}<select name="level" style="display:block;width:100%;padding:9px;border:1px solid var(--line);border-radius:8px">${[0,1,2].map((level,index)=>`<option value="${level}" ${(question?.level??0)===level?'selected':''}>${appLang==='en'?['Basic','Intermediate','Challenge'][index]:['基础','进阶','挑战'][index]}</option>`).join('')}</select></label><label style="display:block;margin:10px 0">${appLang==='en'?'Question text (Chinese)':'题目内容（中文）'}<textarea name="prompt" required maxlength="5000" rows="3" style="display:block;width:100%;padding:9px;border:1px solid var(--line);border-radius:8px">${escapeHtml(question?.prompt||'')}</textarea></label><label style="display:block;margin:10px 0">${appLang==='en'?'Hint 1 (Chinese, optional)':'\u63d0\u793a 1\uff08\u4e2d\u6587\uff0c\u53ef\u9009\uff09'}<textarea name="hint1" maxlength="1000" rows="2" style="display:block;width:100%;padding:9px;border:1px solid var(--line);border-radius:8px">${escapeHtml(question?.hints?.[0]||'')}</textarea></label><label style="display:block;margin:10px 0">${appLang==='en'?'Hint 2 (Chinese, optional)':'\u63d0\u793a 2\uff08\u4e2d\u6587\uff0c\u53ef\u9009\uff09'}<textarea name="hint2" maxlength="1000" rows="2" style="display:block;width:100%;padding:9px;border:1px solid var(--line);border-radius:8px">${escapeHtml(question?.hints?.[1]||'')}</textarea></label><fieldset style="border:1px solid var(--line);border-radius:10px;padding:8px"><legend>${appLang==='en'?'Options · select the correct answer':'选项 · 勾选正确答案'}</legend>${optionFields}</fieldset><label style="display:block;margin:10px 0">${appLang==='en'?'Standard explanation (Chinese)':'标准解析（中文）'}<textarea name="explanation" required maxlength="5000" rows="3" style="display:block;width:100%;padding:9px;border:1px solid var(--line);border-radius:8px">${escapeHtml(question?.explanation||'')}</textarea></label><label style="display:block;margin:10px 0">${appLang==='en'?'Difficulty label':'难度标记'}<input name="difficulty" required maxlength="30" value="${escapeHtml(question?.difficulty||'基础')}" style="display:block;width:100%;padding:9px;border:1px solid var(--line);border-radius:8px"></label><label style="display:block;margin:10px 0">${appLang==='en'?'Source':'来源'}<input name="source" maxlength="200" value="${escapeHtml(question?.source||'')}" style="display:block;width:100%;padding:9px;border:1px solid var(--line);border-radius:8px"></label><button class="primary" type="submit">${appLang==='en'?'Save question':'保存题目'}</button> <button class="soft-btn" type="button" data-editor-cancel>${appLang==='en'?'Cancel':'取消'}</button>`;const rightsField=document.createElement('label');rightsField.style.cssText='display:block;margin:10px 0';rightsField.textContent=appLang==='en'?'Copyright status':'\u7248\u6743\u72b6\u6001';const rightsSelect=document.createElement('select');rightsSelect.name='rights_status';rightsSelect.style.cssText='display:block;width:100%;padding:9px;border:1px solid var(--line);border-radius:8px';[['original',appLang==='en'?'Original work':'\u81ea\u7f16\u9898'],['permission_granted',appLang==='en'?'Permission documented':'\u5df2\u83b7\u6388\u6743'],['permission_pending',appLang==='en'?'Permission pending':'\u8bb8\u53ef\u5f85\u786e\u8ba4'],['restricted',appLang==='en'?'Reuse restricted':'\u7981\u6b62\u590d\u7528'],['unknown',appLang==='en'?'Unknown':'\u672a\u77e5']].forEach(([value,label])=>{const option=document.createElement('option');option.value=value;option.textContent=label;option.selected=value===(question?.rights_status||'unknown');rightsSelect.appendChild(option);});rightsField.appendChild(rightsSelect);form.insertBefore(rightsField,form.querySelector('button[type=submit]'));document.querySelector('#chatBody').appendChild(form);if(!question)form.elements.difficulty.value=['基础','进阶','挑战'][Number(form.elements.level.value)];form.elements.level.addEventListener('change',()=>{form.elements.difficulty.value=['基础','进阶','挑战'][Number(form.elements.level.value)];});document.querySelector('#chatBody').scrollTop=99999;form.querySelector('[data-editor-cancel]').onclick=async()=>{form.remove();if(reviewQuestionEditorReturnId){const id=reviewQuestionEditorReturnId;reviewQuestionEditorReturnId=null;await loadReviewQueue();showReviewQuestion(id);}else await loadQuestionManager();};form.onsubmit=async event=>{event.preventDefault();const rawOptions=[...form.querySelectorAll('[name="option"]')].map((input,index)=>({text:input.value.trim(),index})).filter(item=>item.text),correctRaw=form.querySelector('[name="correct"]:checked');if(rawOptions.length<2){bubble(appLang==='en'?'Enter at least two answer options.':'至少填写两个答案选项。');return;}const correctIndex=rawOptions.findIndex(item=>item.index===Number(correctRaw?.value));if(correctIndex<0){bubble(appLang==='en'?'Choose which option is correct.':'请勾选正确答案。');return;}const subjectValue=form.elements.subject_name.value.trim(),skillValue=form.elements.skill_name.value.trim(),levelValue=Number(form.elements.level.value);if(question&&(subjectValue!==question.subject||skillValue!==question.skill||levelValue!==question.level)){bubble(appLang==='en'?'Keep the subject, skill and level unchanged when editing.':'编辑时请保持科目、知识点和难度不变。');return;}const payload={question_id:question?.id||null,subject_name:subjectValue,skill_name:skillValue,level:levelValue,difficulty:form.elements.difficulty.value.trim(),prompt:form.elements.prompt.value.trim(),options:rawOptions.map(item=>item.text),correct_index:correctIndex,hints:[form.elements.hint1.value.trim(),form.elements.hint2.value.trim()].filter(Boolean),explanation:form.elements.explanation.value.trim(),source:form.elements.source.value.trim(),rights_status:form.elements.rights_status.value};try{const response=await fetch('/api/exams/'+encodeURIComponent(activeExam)+'/questions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}),data=await response.json();if(!response.ok)throw new Error(data.error||'question save failed');form.remove();await refreshExamWorkspace(activeExam);const examsResponse=await fetch('/api/exams');if(examsResponse.ok){const exams=await examsResponse.json();examProfiles=exams.exams||examProfiles;localStorage.setItem('ocExamProfiles',JSON.stringify(examProfiles));}bubble(data.review_status==='reviewed'?(appLang==='en'?'No content changed; the existing review status was kept.':'内容没有变化，保留了原审核状态。'):(appLang==='en'?'Question saved as a draft. Please review it before use.':'题目已保存为草稿，请审核后再用于正式学习。'));if(reviewQuestionEditorReturnId){const id=reviewQuestionEditorReturnId;reviewQuestionEditorReturnId=null;await loadReviewQueue();showReviewQuestion(id);}else chatMenu(false);}catch(error){const messages={question_has_attempts:appLang==='en'?'This question already has attempts. Create a new question to preserve study history.':'这道题已有作答记录，为保护历史记录，不能修改内容；请新增题目。',catalog_levels_must_be_contiguous:appLang==='en'?'Add question levels in order, starting from Basic.':'请按基础、进阶、挑战的顺序添加题目。',invalid_question_options:appLang==='en'?'Enter two to four non-empty options.':'请填写 2 到 4 个选项。'};bubble(messages[error.message]|| (appLang==='en'?'Could not save this question. Check all fields.':'题目保存失败，请检查填写内容。'));}};}
const handleChatBeforeCatalogImport=handleChat;
let reviewQueueItems=[];
async function loadReviewQueue(){try{const response=await fetch('/api/exams/'+encodeURIComponent(activeExam)+'/review-queue');if(!response.ok)throw new Error('review queue unavailable');const data=await response.json();reviewQueueItems=data.questions||[];if(!reviewQueueItems.length){bubble(appLang==='en'?'There are no draft questions waiting for review.':'目前没有等待审核的草稿题目。');choices([[appLang==='en'?'Back to start':'回到开始','menu']]);return;}bubble(appLang==='en'?'Choose a draft question to review:':'选择一道草稿题进行审核：');choices(reviewQueueItems.map(item=>[`${item.subject} · ${item.skill} · ${appLang==='en'?'Question ':'第'}${item.level+1}${appLang==='en'?'':'题'}`,'reviewitem',item.id]).concat([[appLang==='en'?'Back':'返回','menu']]));}catch(error){bubble(appLang==='en'?'Could not load draft questions for review.':'暂时无法读取待审核题目。');choices([[appLang==='en'?'Back to start':'回到开始','menu']]);}}
function showReviewQuestion(questionId){const item=reviewQueueItems.find(question=>question.id===questionId);if(!item)return;bubble(`${item.subject} · ${item.skill} · ${appLang==='en'?'Question ':'\u7b2c'}${item.level+1}${appLang==='en'?'':'\u9898'}`,'user');const panel=document.createElement('article');panel.className='chat-card';panel.style.cssText='background:#fff;border:1px solid var(--line);box-shadow:var(--shadow);max-width:100%;margin:10px 0';panel.innerHTML=`<b>${appLang==='en'?'Review this question':'\u5ba1\u6838\u8fd9\u9053\u9898'}</b><p><strong>${appLang==='en'?'Question':'\u9898\u76ee'}</strong><br><span data-no-translate>${escapeHtml(item.prompt)}</span></p><div>${item.options.map((option,index)=>`<div>${String.fromCharCode(65+index)}. <span data-no-translate>${escapeHtml(option)}</span></div>`).join('')}</div><p><strong>${appLang==='en'?'Hints':'\u63d0\u793a'}</strong><br>${item.hints?.length?item.hints.map((hint,index)=>`<div>${index+1}. <span data-no-translate>${escapeHtml(hint)}</span></div>`).join(''):(appLang==='en'?'No hints provided.':'\u672a\u63d0\u4f9b\u63d0\u793a\u3002')}</p><p><strong>${appLang==='en'?'Correct answer':'\u6b63\u786e\u7b54\u6848'}</strong><br>${String.fromCharCode(65+item.correct_index)}. <span data-no-translate>${escapeHtml(item.options[item.correct_index])}</span></p><p><strong>${appLang==='en'?'Standard explanation':'\u6807\u51c6\u89e3\u6790'}</strong><br><span data-no-translate>${escapeHtml(item.explanation)}</span></p><p><strong>${appLang==='en'?'Source':'\u6765\u6e90'}</strong><br><span data-no-translate>${escapeHtml(item.source||'')}</span></p>`;const rightsNames=appLang==='en'?{original:'Original work',permission_granted:'Permission documented',permission_pending:'Permission pending',restricted:'Reuse restricted',unknown:'Unknown'}:{original:'\u81ea\u7f16\u9898',permission_granted:'\u5df2\u83b7\u6388\u6743',permission_pending:'\u8bb8\u53ef\u5f85\u786e\u8ba4',restricted:'\u7981\u6b62\u590d\u7528',unknown:'\u672a\u77e5'},rightsEligible=['original','permission_granted'].includes(item.rights_status),rightsInfo=document.createElement('p');rightsInfo.textContent=(appLang==='en'?'Copyright status: ':'\u7248\u6743\u72b6\u6001\uff1a')+(rightsNames[item.rights_status]||rightsNames.unknown);panel.appendChild(rightsInfo);if(!rightsEligible){const note=document.createElement('p');note.className='small';note.textContent=appLang==='en'?'Approval is blocked until reuse rights are confirmed in the editor.':'\u7248\u6743\u72b6\u6001\u786e\u8ba4\u540e\u624d\u80fd\u5ba1\u6838\u901a\u8fc7\uff0c\u8bf7\u5148\u5728\u7f16\u8f91\u5668\u4e2d\u6838\u5b9e\u5e76\u8bbe\u7f6e\u3002';panel.appendChild(note);}const checklistLabels=['\u8bf7\u6838\u5bf9\u9898\u5e72\u4e0e\u6240\u6709\u9009\u9879\uff0c\u786e\u8ba4\u8868\u8ff0\u5b8c\u6574\u6e05\u6670','\u72ec\u7acb\u786e\u8ba4\u53ea\u6709\u4e00\u4e2a\u6b63\u786e\u7b54\u6848','\u786e\u8ba4\u6807\u51c6\u89e3\u6790\u652f\u6301\u6240\u6807\u7b54\u6848','\u68c0\u67e5\u9898\u76ee\u6765\u6e90\u53ca\u4f7f\u7528\u8bb8\u53ef','\u786e\u8ba4\u77e5\u8bc6\u70b9\u3001\u96be\u5ea6\u4e0e\u5e74\u9f84\u9002\u5b9c'],checkKeys=['prompt_and_options','correct_answer','explanation','source_and_permissions','age_appropriate'];panel.insertAdjacentHTML('beforeend','<fieldset class="review-checklist" data-question-id="'+escapeHtml(item.id)+'" style="margin:14px 0;padding:10px;border:1px solid var(--line);border-radius:10px"><legend>\u5ba1\u6838\u6e05\u5355</legend>'+checklistLabels.map((label,index)=>'<label style="display:block;margin:7px 0"><input type="checkbox" data-review-check="'+checkKeys[index]+'"> '+label+'</label>').join('')+'</fieldset>');document.querySelector('#chatBody').appendChild(panel);choices([[appLang==='en'?'Confirm reviewed':'\u786e\u8ba4\u5ba1\u6838\u901a\u8fc7','approvereview',item.id],[appLang==='en'?'Leave as draft':'\u4fdd\u7559\u8349\u7a3f','keepreviewdraft',item.id],[appLang==='en'?'Back to review list':'\u8fd4\u56de\u5f85\u5ba1\u6838\u5217\u8868','reviewqueue']]);const approve=document.querySelector('#chatBody .chat-options:last-child button[data-chat="approvereview"]');if(approve){const update=()=>{approve.disabled=!rightsEligible||[...panel.querySelectorAll('[data-review-check]')].some(check=>!check.checked);};update();panel.addEventListener('change',update);}}
async function approveReviewQuestion(questionId){const panel=[...document.querySelectorAll('.review-checklist')].find(item=>item.dataset.questionId===questionId);const checklist=panel?Object.fromEntries([...panel.querySelectorAll('[data-review-check]')].map(item=>[item.dataset.reviewCheck,item.checked])):null;if(!checklist||Object.values(checklist).some(value=>!value)){bubble(appLang==='en'?'Complete every review check before approval.':'请先完成全部审核核对项。');return;}try{const response=await fetch('/api/exams/'+encodeURIComponent(activeExam)+'/questions/'+encodeURIComponent(questionId)+'/review',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({status:'reviewed',checklist})});if(!response.ok)throw new Error('review save failed');bubble(appLang==='en'?'Question marked as reviewed.':'题目已标记为审核通过。');await refreshExamWorkspace(activeExam);await loadReviewQueue();}catch(error){bubble(appLang==='en'?'Could not save the review status.':'暂时无法保存审核状态。');}}
handleChat=function(action,value){if(action==='catalogtemplate'){downloadCatalogTemplate();return;}if(action==='importcatalog'){catalogUpload.value='';catalogUpload.click();return;}if(action==='managequestions'){loadQuestionManager();return;}if(action==='newquestion'){openQuestionEditor();return;}if(action==='editquestion'){const question=questionManagerItems.find(item=>item.id===value);if(question)openQuestionEditor(question);return;}if(action==='reviewqueue'){loadReviewQueue();return;}if(action==='reviewitem'){showReviewQuestion(value);return;}if(action==='approvereview'){approveReviewQuestion(value);return;}if(action==='keepreviewdraft'){bubble(appLang==='en'?'Left as a draft.':'已保留为草稿。');loadReviewQueue();return;}return handleChatBeforeCatalogImport(action,value);};
chatProgress=function(){bubble(appLang==='en'?'Choose a reporting period. This includes every answer, including practice outside a plan.':'请选择统计时间。报告会统计这段时间内的所有答题，包括计划外练习。');choices([[appLang==='en'?'Last 7 days':'近 7 天','progressperiod','7d'],[appLang==='en'?'Last 30 days':'近 30 天','progressperiod','30d'],[appLang==='en'?'All time':'全部时间','progressperiod','all'],[appLang==='en'?'Back':'返回','menu']]);};
async function loadLearningReport(period){try{const response=await fetch('/api/report?exam_id='+encodeURIComponent(activeExam)+'&period='+encodeURIComponent(period));if(!response.ok)throw new Error('report unavailable');const report=await response.json();if(!report.attempted){bubble(appLang==='en'?'No practice was recorded in this period yet.':'这段时间还没有答题记录。');choices([[appLang==='en'?'Choose another period':'换个统计时间','progress'],[appLang==='en'?'Back to start':'回到开始','menu']]);return null;}const periodName=appLang==='en'?({ '7d':'Last 7 days','30d':'Last 30 days','all':'All time'}[period]):({'7d':'近 7 天','30d':'近 30 天','all':'全部时间'}[period]);const bars=report.daily.map(day=>day.attempted?'▮':'·').join('');const subjectLines=report.subjects.map(subject=>{
const errorLabels={misread:['Misread','\u8bfb\u9519\u9898\u610f'],concept:['Concept','\u6982\u5ff5\u4e0d\u6e05'],calculation:['Calculation','\u8ba1\u7b97\u5931\u8bef'],guess:['Guess / unsure','\u4e0d\u786e\u5b9a\u6216\u731c\u6d4b'],other:['Other','\u5176\u4ed6']};
const nextStepLabels={try_more:['Try more different questions','\u518d\u7ec3\u51e0\u9053\u4e0d\u540c\u7684\u9898'],review_later:['Retest later with a new question','\u7a0d\u540e\u7528\u65b0\u9898\u590d\u6d4b'],review_mistakes:['Review mistakes','\u590d\u4e60\u9519\u9898'],try_variation:['Try a variation on this skill','\u7ec3\u4e60\u540c\u6280\u80fd\u53d8\u5f0f\u9898']};
const commonError=Object.entries(subject.error_types||{}).sort((a,b)=>b[1]-a[1])[0];
const recommendations=subject.skills.slice(0,2).map(skill=>`${skill.name}: ${(nextStepLabels[skill.next_step]||nextStepLabels.try_more)[appLang==='en'?0:1]}`);
const accuracy=`${subject.correct}/${subject.attempted} (${subject.accuracy}%)`;
const time=`${Math.round(subject.duration_ms/60000)} ${appLang==='en'?'min':'\u5206\u949f'}`;
const errorText=commonError?`${appLang==='en'?'; common difficulty: ':'\uff1b\u5e38\u89c1\u9519\u56e0\uff1a'}${(errorLabels[commonError[0]]||errorLabels.other)[appLang==='en'?0:1]} (${commonError[1]})`:'';
const actionText=recommendations.length?`${appLang==='en'?'; next: ':'\uff1b\u4e0b\u4e00\u6b65\uff1a'}${recommendations.join(appLang==='en'?'; ':'\uff1b')}`:'';
return `${subject.name}: ${accuracy}, ${time}${errorText}${actionText}`;
});bubble(`${appLang==='en'?'Learning report':'学习报告'} · ${periodName}\n${appLang==='en'?'Answered':'答题'} ${report.attempted} ${appLang==='en'?'· accuracy':'题 · 正确率'} ${report.accuracy}% · ${appLang==='en'?'practice time':'练习用时'} ${Math.round(report.duration_ms/60000)} ${appLang==='en'?'min':'分钟'}\n${appLang==='en'?'Daily activity':'每日答题'} ${bars}\n\n${subjectLines.join('\n')}`);choices([[appLang==='en'?'Choose another period':'换个统计时间','progress'],[appLang==='en'?'Back to start':'回到开始','menu']]);return report;}catch(error){bubble(appLang==='en'?'Could not load the learning report. Check that the app server is running.':'无法读取学习报告，请确认 App 服务正在运行。');choices([[appLang==='en'?'Back to start':'回到开始','menu']]);return null;}}
const handleChatBeforeReport=handleChat;handleChat=function(action,value){if(action==='progressperiod'){loadLearningReport(value);return;}return handleChatBeforeReport(action,value);};
const renderBeforeErrorTag=renderQuestion;renderQuestion=function(){renderBeforeErrorTag();if(!showAnswer||answerWasCorrect||!currentAttemptId)return;const feedback=document.querySelector('#quizRoot .feedback');if(!feedback||feedback.querySelector('.error-type-picker'))return;const picker=document.createElement('div');picker.className='error-type-picker';picker.style.cssText='margin-top:12px';picker.innerHTML=`<div class="small">${appLang==='en'?'What made this question difficult? (optional)':'这题主要是哪里出错了？（可选）'}</div><div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">${[['misread','Misread the question','读错题意'],['concept','Concept not clear','概念不熟'],['calculation','Calculation error','计算失误'],['guess','Unsure / guessed','不确定或猜测'],['other','Other','其他']].map(([type,en,zh])=>`<button type="button" class="soft-btn" data-error-type="${type}" style="padding:6px 9px;font-size:13px">${appLang==='en'?en:zh}</button>`).join('')}</div><div class="small" data-error-status style="margin-top:5px"></div>`;feedback.appendChild(picker);picker.querySelectorAll('[data-error-type]').forEach(button=>button.onclick=async()=>{const buttons=[...picker.querySelectorAll('[data-error-type]')];buttons.forEach(item=>item.disabled=true);try{const response=await fetch('/api/attempts/'+encodeURIComponent(currentAttemptId)+'/error-type',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({error_type:button.dataset.errorType})});if(!response.ok)throw new Error('error type save failed');picker.querySelector('[data-error-status]').textContent=appLang==='en'?'Saved. This helps spot patterns over time.':'已记录，之后可以用来查看常见错因。';}catch(error){buttons.forEach(item=>item.disabled=false);picker.querySelector('[data-error-status]').textContent=appLang==='en'?'Could not save this tag.':'错因暂时无法保存，请稍后重试。';}});};
function questionForLevel(skill,level){return skill?.questions.find(question=>Number(question[6])===Number(level))||null;}
chatCount=function(skillId){chatDraft.skillId=skillId;const skill=Object.values(subjects).flatMap(subject=>subject.skills).find(item=>item.id===skillId),available=(skill?.questions||[]).filter(question=>question[5]==='reviewed').length;if(!available){bubble(appLang==='en'?'This skill has no approved questions yet.':'\u8fd9\u4e2a\u77e5\u8bc6\u70b9\u8fd8\u6ca1\u6709\u5ba1\u6838\u901a\u8fc7\u7684\u9898\u76ee');choices(chatRole==='parent'?[[appLang==='en'?'Review draft questions':'\u5ba1\u6838\u8349\u7a3f\u9898','reviewqueue'],[appLang==='en'?'Back to start':'\u56de\u5230\u5f00\u59cb','menu']]:[[appLang==='en'?'Back':'\u8fd4\u56de','menu']]);return;}bubble(appLang==='en'?'How many questions would you like to practise?':'\u6bcf\u6b21\u7ec3\u51e0\u9898\u6bd4\u8f83\u5408\u9002\uff1f');choices(Array.from({length:Math.min(3,available)},(_,index)=>[appLang==='en'?String(index+1)+' question'+(index?'s':''):String(index+1)+' \u9898','count',String(index+1)]).concat([[appLang==='en'?'Back':'\u8fd4\u56de','menu']]));};
function formatProfileDate(value){const date=new Date(value+'T00:00:00');return Number.isNaN(date.getTime())?value:new Intl.DateTimeFormat(appLang==='en'?'en-AU':'zh-CN',{year:'numeric',month:'long',day:'numeric'}).format(date);}
function renderExamDates(profile){const panel=document.querySelector('#datesPanel');if(!panel)return;const en=appLang==='en',dates=[...(profile.dates||[])].filter(item=>item?.date).sort((a,b)=>a.date.localeCompare(b.date)),labels=en?{'\u62a5\u540d\u5f00\u653e':'Applications open','\u62a5\u540d\u622a\u6b62':'Applications close','OC \u8003\u8bd5\u65e5\uff08\u7b2c\u4e00\u5929\uff09':'OC placement test - Day 1','OC \u8003\u8bd5\u65e5\uff08\u7b2c\u4e8c\u5929\uff09':'OC placement test - Day 2','\u8865\u8003':'Make-up test','\u6700\u540e\u66f4\u6539\u5b66\u6821\u5fd7\u613f':'Last day to change school choices'}:{};panel.querySelector('.section-head h2').textContent=(en?'\uD83D\uDCC5 Important dates':'\uD83D\uDCC5 \u91cd\u8981\u65e5\u671f')+' - '+profile.name;panel.querySelector('.section-head p').textContent=en?`Exam year ${profile.examYear||'?'} - Year 5 entry ${profile.entryYear||'?'}`:`${profile.examYear||'?'} \u5e74\u8003\u8bd5 - ${profile.entryYear||'?'} \u5e74 Year 5 \u5165\u5b66`;const now=new Date(),today=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-'),futureIndex=dates.findIndex(item=>item.date>=today);panel.querySelector('.dates').innerHTML=dates.map((item,index)=>{const days=Math.round((new Date(item.date+'T00:00:00')-new Date(today+'T00:00:00'))/86400000),status=days<0?(en?'Passed':'\u5df2\u7ed3\u675f'):days===0?(en?'Today':'\u4eca\u5929'):(en?'In '+days+' days':'\u8fd8\u6709 '+days+' \u5929');return `<article class="date-card ${index===futureIndex?'main-date':''}"><div class="date-label">${escapeHtml(labels[item.label]||item.label)}</div><div class="date">${escapeHtml(formatProfileDate(item.date))}</div><div class="date-desc">${status}</div></article>`;}).join('')||(en?'<div class="empty">No dates have been added.</div>':'<div class="empty">\u5c1a\u672a\u6dfb\u52a0\u91cd\u8981\u65e5\u671f\u3002</div>');const official=panel.querySelector('.official');official.textContent='';official.append(document.createTextNode(en?`Dates may change. Last checked ${profile.lastVerified||'not recorded'}. `:`\u65e5\u671f\u53ef\u80fd\u8c03\u6574\u3002\u6700\u540e\u6838\u5bf9\uff1a${profile.lastVerified||'\u672a\u8bb0\u5f55'}\u3002`));if(profile.officialUrl){const link=document.createElement('a');link.href=profile.officialUrl;link.target='_blank';link.rel='noopener';link.textContent=en?'Check official source':'\u67e5\u770b\u5b98\u65b9\u65e5\u7a0b';official.append(link);}official.append(document.createTextNode(en?'. Use the admission ticket for the assigned test day. Calendar reminders can be exported.':'\u3002\u8003\u8bd5\u65e5\u671f\u4ee5\u51c6\u8003\u8bc1\u4e3a\u51c6\u3002\u53ef\u5bfc\u51fa\u65e5\u5386\u63d0\u9192\u3002'));}
chatDates=function(){const profile=examProfiles.find(item=>item.id===activeExam),en=appLang==='en';if(!profile){bubble(en?'No exam profile is selected.':'\u5c1a\u672a\u9009\u62e9\u8003\u8bd5\u6863\u6848\u3002');return;}const names=en?{'\u62a5\u540d\u5f00\u653e':'Applications open','\u62a5\u540d\u622a\u6b62':'Applications close','OC \u8003\u8bd5\u65e5\uff08\u7b2c\u4e00\u5929\uff09':'OC placement test - Day 1','OC \u8003\u8bd5\u65e5\uff08\u7b2c\u4e8c\u5929\uff09':'OC placement test - Day 2','\u8865\u8003':'Make-up test','\u6700\u540e\u66f4\u6539\u5b66\u6821\u5fd7\u613f':'Last day to change school choices'}:{};const dates=(profile.dates||[]).slice().sort((a,b)=>a.date.localeCompare(b.date));bubble(`${profile.name} - ${en?'Important dates':'\u91cd\u8981\u65e5\u671f'}\n${dates.length?dates.map(item=>`${formatProfileDate(item.date)} - ${names[item.label]||item.label}`).join('\n'):(en?'No dates have been added.':'\u5c1a\u672a\u6dfb\u52a0\u65e5\u671f\u3002')}\n${en?'Last checked: ':'\u6700\u540e\u6838\u5bf9\uff1a'}${profile.lastVerified||(en?'not recorded':'\u672a\u8bb0\u5f55')}`);if(profile.officialUrl){const link=document.createElement('a');link.href=profile.officialUrl;link.target='_blank';link.rel='noopener';link.textContent=en?'Open official source':'\u6253\u5f00\u5b98\u65b9\u65e5\u7a0b';link.style.display='block';link.style.margin='0 0 14px';document.querySelector('#chatBody').appendChild(link);}choices([[en?'Export calendar reminders':'\u5bfc\u51fa\u65e5\u5386\u63d0\u9192','calendar'],[en?'Back to start':'\u56de\u5230\u5f00\u59cb','menu']]);};
function exportProfileCalendar(){const profile=examProfiles.find(item=>item.id===activeExam),now=new Date(),today=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-'),events=(profile?.dates||[]).filter(item=>item.date>=today);if(!events.length){toast(appLang==='en'?'There are no upcoming dates to export.':'\u6ca1\u6709\u53ef\u5bfc\u51fa\u7684\u672a\u6765\u65e5\u671f\u3002');return;}const escapeIcs=value=>String(value).replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;'),stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');const ics=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//OC Study//Calendar Reminder//EN','CALSCALE:GREGORIAN','METHOD:PUBLISH',...events.flatMap((item,index)=>{const title=escapeIcs(`${profile.name} - ${item.label}`);return ['BEGIN:VEVENT',`UID:${profile.id}-${item.date}-${index}@oc-study.local`,`DTSTAMP:${stamp}`,`DTSTART;VALUE=DATE:${item.date.replace(/-/g,'')}`,`SUMMARY:${title}`,'BEGIN:VALARM','TRIGGER:-P7D','ACTION:DISPLAY',`DESCRIPTION:${title}`,'END:VALARM','END:VEVENT'];}),'END:VCALENDAR'].join('\r\n');const blob=new Blob([ics],{type:'text/calendar;charset=utf-8'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`${profile.id}-${profile.entryYear||'exam'}-dates.ics`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);toast(appLang==='en'?'Calendar file exported.':'\u65e5\u5386\u6587\u4ef6\u5df2\u5bfc\u51fa\u3002');}
document.querySelector('#remindBtn').onclick=exportProfileCalendar;const renderHomeBeforeDateProfile=renderHome;renderHome=function(...args){renderHomeBeforeDateProfile(...args);const profile=examProfiles.find(item=>item.id===activeExam);if(profile)renderExamDates(profile);};window.appLoadPromise?.then(()=>{const profile=examProfiles.find(item=>item.id===activeExam);if(profile)renderExamDates(profile);});
let noReviewedQuestions=false;
start=function(sub,selectedSkills,kind,count=1,planId=null){if(kind==='diagnostic'||kind==='timed')diagnosticResults=[];if(sessionInterval)clearInterval(sessionInterval);sessionInterval=null;sessionDeadline=kind==='timed'?Date.now()+(activeSectionPractice?.duration_minutes||10)*60*1000:0;timingIndex=-1;currentAttemptId=null;mode=kind;currentPlanId=planId;currentSubject=sub;queue=[];for(const skillId of selectedSkills){const skill=subjects[sub]?.skills.find(item=>item.id===skillId);if(!skill)continue;const available=skill.questions.map((q,index)=>({skill,q,level:Number.isInteger(q[6])?q[6]:index,questionId:q[7]||skill.id+'-'+index})).filter(item=>item.q[5]==='reviewed');if(kind==='diagnostic'||kind==='timed')queue.push(...available);else if(kind==='plan')queue.push(...available.slice(0,count));else{const desired=kind==='weak'?0:(state.scores[skill.id]||[]).filter(Boolean).length>=2?2:1;const candidate=available.find(item=>item.level===desired)||available[0];if(candidate)queue.push(candidate);}}if(kind==='timed'&&activeSectionPractice)queue=queue.slice(0,activeSectionPractice.question_count);qIndex=0;showAnswer=false;selected=-1;hintsRevealed=0;showExplanation=false;answerWasCorrect=false;noReviewedQuestions=queue.length===0;go('practice');renderQuestion();};
const renderBeforeAvailabilityGate=renderQuestion;
renderQuestion=function(){if(noReviewedQuestions){const root=document.querySelector('#quizRoot');root.innerHTML=`<div class="quiz"><h2>${appLang==='en'?'No approved questions yet':'\u6682\u65f6\u6ca1\u6709\u5ba1\u6838\u901a\u8fc7\u7684\u9898\u76ee'}</h2><p>${appLang==='en'?'A parent can review draft questions from the chat menu before they are used for practice.':'\u5bb6\u957f\u53ef\u4ee5\u5148\u5728\u804a\u5929\u83dc\u5355\u5ba1\u6838\u8349\u7a3f\u9898\uff0c\u901a\u8fc7\u540e\u518d\u7528\u4e8e\u7ec3\u4e60\u3002'}</p><button class="soft-btn" id="returnChat">${appLang==='en'?'Return to chat':'\u8fd4\u56de\u804a\u5929'}</button></div>`;root.querySelector('#returnChat').onclick=()=>{go('home');chatStart();};return;}renderBeforeAvailabilityGate();if(showAnswer&&!answerWasCorrect&&showExplanation&&queue[qIndex]?.q[8]){const feedback=document.querySelector('#quizRoot .feedback');if(feedback&&!feedback.querySelector('.correct-answer')){const answer=document.createElement('div');answer.className='small correct-answer';answer.dataset.noTranslate='';answer.style.marginTop='8px';answer.textContent=(appLang==='en'?'Correct answer: ':'\u6b63\u786e\u7b54\u6848\uff1a')+queue[qIndex].q[8];feedback.appendChild(answer);}}};
let dueRetests=[];async function loadRetests(){try{const response=await fetch('/api/retests?exam_id='+encodeURIComponent(activeExam));if(!response.ok)throw new Error('retest list unavailable');const data=await response.json();dueRetests=data.recommendations||[];if(!dueRetests.length){bubble(appLang==='en'?'No new-question retests are due yet. Retests appear three days after a missed question, when a reviewed, unseen question is available for that skill.':'目前没有到期的换题复测。答错满三天后，如果该知识点有已审核且未做过的新题，系统会提供复测。');choices([[appLang==='en'?'Back to start':'回到开始','menu']]);return;}bubble(appLang==='en'?'Choose a skill for a fresh-question retest:':'选择一个知识点，用新题复测：');choices(dueRetests.map(item=>[`${item.subject_name} · ${item.skill_name} · ${appLang==='en'?'Question '+(item.level+1):'第'+(item.level+1)+'题'}`,'startretest',item.skill_id]).concat([[appLang==='en'?'Back':'返回','menu']]));}catch(error){bubble(appLang==='en'?'Could not load retests right now.':'暂时无法读取复测建议。');choices([[appLang==='en'?'Back to start':'回到开始','menu']]);}}
function startRetest(skillId){const recommendation=dueRetests.find(item=>item.skill_id===skillId),skill=recommendation&&Object.values(subjects).flatMap(subject=>subject.skills).find(item=>item.id===skillId);if(!recommendation||!questionForLevel(skill,recommendation.level)){bubble(appLang==='en'?'This retest question is no longer available.':'这道复测题暂时不可用。');return;}bubble(appLang==='en'?'Fresh-question retest · '+recommendation.skill_name:'换题复测 · '+recommendation.skill_name,'user');mode='retest';currentPlanId=null;currentSubject=recommendation.subject_id;queue=[{skill,q:questionForLevel(skill,recommendation.level),level:recommendation.level,questionId:recommendation.question_id}];qIndex=0;hintsRevealed=0;showExplanation=false;showAnswer=false;selected=-1;answerWasCorrect=false;go('practice');renderQuestion();}
const chatMenuBeforeRetests=chatMenu;chatMenu=function(showGreeting=true){chatMenuBeforeRetests(showGreeting);if(activeExam==='oc'){const box=document.querySelector('#chatBody .chat-options:last-child');if(box){const button=document.createElement('button');button.textContent=appLang==='en'?'Review due retests':'查看到期复测';button.dataset.chat='retests';box.appendChild(button);}}};
const handleChatBeforeRetests=handleChat;handleChat=function(action,value){if(action==='retests'){loadRetests();return;}if(action==='startretest'){startRetest(value);return;}return handleChatBeforeRetests(action,value);};
const reportBeforeErrorSummary=loadLearningReport;
loadLearningReport=async function(period){
const report=await reportBeforeErrorSummary(period);
if(chatRole!=='parent'||!report)return;
const counts={};
for(const subject of report.subjects)for(const [type,count] of Object.entries(subject.error_types||{}))counts[type]=(counts[type]||0)+count;
const labels=appLang==='en'?{misread:'misreading',concept:'concept',calculation:'calculation',guess:'guessing',other:'other'}:{misread:'\u8bfb\u9898',concept:'\u6982\u5ff5',calculation:'\u8ba1\u7b97',guess:'\u731c\u6d4b',other:'\u5176\u4ed6'};
const summary=Object.entries(counts).sort((a,b)=>b[1]-a[1]).map(([type,count])=>`${labels[type]||type} ${count}`).join(appLang==='en'?', ':'\u3001');
const trends=report.subjects.map(subject=>subject.name+': '+subject.daily.slice(-7).map(day=>day.attempted?'\u25AE':'\u00B7').join('')).join('\n');
if(!summary&&!trends)return;
const root=document.querySelector('#chatBody'),buttons=root.querySelector('.chat-options:last-child');
if(buttons)buttons.remove();
bubble([trends?(appLang==='en'?'Subject activity (last 7 days):\n':'\u5404\u79d1\u8fd1 7 \u5929\u7b54\u9898\uff1a\n')+trends:'',summary?(appLang==='en'?'Common error reasons: ':'\u5e38\u89c1\u9519\u56e0\uff1a')+summary:''].filter(Boolean).join('\n'));
if(buttons){root.appendChild(buttons);buttons.querySelector('button')?.focus({preventScroll:true});}
};
catalogUpload.addEventListener('change',()=>{const file=catalogUpload.files?.[0];if(file)importExamCatalog(file);});

translations['\u786e\u8ba4\u7b54\u6848']='Submit answer';translations['\u6e05\u9664\u9009\u62e9']='Clear selection';let activeSectionPractice=null;
const chatMenuBeforeSections=chatMenu;
chatMenu=function(showGreeting=true){chatMenuBeforeSections(showGreeting);const profile=examProfiles.find(item=>item.id===activeExam);if(profile?.sections?.length){const box=document.querySelector('#chatBody .chat-options:last-child');if(box){const button=document.createElement('button');button.textContent=appLang==='en'?'Timed section practice':'\u5206\u79d1\u9650\u65f6\u7ec3\u4e60';button.dataset.chat='sections';box.appendChild(button);}}};
function chooseTimedSection(){const profile=examProfiles.find(item=>item.id===activeExam),sections=profile?.sections||[];if(!sections.length){bubble(appLang==='en'?'No timed sections are configured for this exam profile.':'\u6b64\u8003\u8bd5\u6863\u6848\u8fd8\u6ca1\u6709\u5206\u79d1\u9650\u65f6\u89c4\u5219\u3002');choices([[appLang==='en'?'Back to start':'\u56de\u5230\u5f00\u59cb','menu']]);return;}bubble(appLang==='en'?'Choose a section. The timer follows the exam profile; the question bank may contain fewer approved questions than the official section size.':'\u9009\u62e9\u4e00\u4e2a\u79d1\u76ee\u3002\u8ba1\u65f6\u6309\u8003\u8bd5\u6863\u6848\u6267\u884c\uff1b\u5f53\u524d\u5df2\u5ba1\u6838\u9898\u5e93\u53ef\u80fd\u5c11\u4e8e\u5b98\u65b9\u9898\u6570\u3002');choices(sections.map((section,index)=>[`${appLang==='en'?({ '\u9605\u8bfb':'Reading','\u6570\u5b66\u63a8\u7406':'Mathematical Reasoning','\u601d\u7ef4\u80fd\u529b':'Thinking Skills'}[section.subject]||section.subject):section.subject} \u00b7 ${section.question_count} ${appLang==='en'?'questions':'\u9898'} \u00b7 ${section.duration_minutes} ${appLang==='en'?'min':'\u5206\u949f'}`,'startsection',String(index)]).concat([[appLang==='en'?'Back to start':'\u56de\u5230\u5f00\u59cb','menu']]));}
function startTimedSection(index){const profile=examProfiles.find(item=>item.id===activeExam),rule=profile?.sections?.[Number(index)];if(!rule)return;const match=Object.entries(subjects).find(([,subject])=>subject.name===rule.subject);if(!match){bubble(appLang==='en'?'This section has no question-bank subject mapped yet.':'\u8fd9\u4e2a\u8003\u8bd5\u79d1\u76ee\u8fd8\u6ca1\u6709\u5bf9\u5e94\u7684\u9898\u5e93\u79d1\u76ee\u3002');choices([[appLang==='en'?'Back to sections':'\u8fd4\u56de\u5206\u79d1\u5217\u8868','sections'],[appLang==='en'?'Back to start':'\u56de\u5230\u5f00\u59cb','menu']]);return;}const [subjectId,subject]=match,available=subject.skills.reduce((total,skill)=>total+skill.questions.filter(question=>question[5]==='reviewed').length,0);if(!available){bubble(appLang==='en'?'There are no approved questions in this section yet. A parent can review draft questions first.':'\u672c\u5206\u79d1\u6682\u65f6\u6ca1\u6709\u5ba1\u6838\u901a\u8fc7\u7684\u9898\u76ee\u3002\u5bb6\u957f\u53ef\u4ee5\u5148\u5ba1\u6838\u8349\u7a3f\u9898\u3002');choices((chatRole==='parent'?[[appLang==='en'?'Review draft questions':'\u5ba1\u6838\u8349\u7a3f\u9898','reviewqueue']]:[]).concat([[appLang==='en'?'Back to sections':'\u8fd4\u56de\u5206\u79d1\u5217\u8868','sections']]));return;}activeSectionPractice=rule;bubble(`${appLang==='en'?'Start':'\u5f00\u59cb'} \u00b7 ${rule.subject} \u00b7 ${rule.duration_minutes} ${appLang==='en'?'minutes':'\u5206\u949f'} \u00b7 ${Math.min(available,rule.question_count)}/${rule.question_count} ${appLang==='en'?'approved questions available':'\u9053\u5df2\u5ba1\u6838\u9898\u76ee\u53ef\u7528'}`,'user');start(subjectId,subject.skills.map(skill=>skill.id),'timed');}
const handleChatBeforeSections=handleChat;
handleChat=function(action,value){if(action==='sections'){chooseTimedSection();return;}if(action==='startsection'){startTimedSection(value);return;}if(action==='timed')activeSectionPractice=null;return handleChatBeforeSections(action,value);};
const loadQuestionManagerBeforeLifecycle=loadQuestionManager;
loadQuestionManager=async function(){await loadQuestionManagerBeforeLifecycle();const box=document.querySelector('#chatBody .chat-options:last-child');if(!box)return;for(const item of questionManagerItems){const editButton=[...box.querySelectorAll('[data-chat="editquestion"]')].find(button=>button.dataset.value===item.id);if(!editButton)continue;const lifecycleButton=document.createElement('button');lifecycleButton.textContent=item.retired_at?(appLang==='en'?'Restore for review':'\u6062\u590d\uff08\u9700\u91cd\u65b0\u5ba1\u6838\uff09'):(appLang==='en'?'Retire question':'\u4e0b\u67b6\u9898\u76ee');lifecycleButton.dataset.chat=item.retired_at?'restorequestion':'retirequestion';lifecycleButton.dataset.value=item.id;const historyButton=document.createElement('button');historyButton.textContent=appLang==='en'?'Version history':'\u7248\u672c\u8bb0\u5f55';historyButton.dataset.chat='questionhistory';historyButton.dataset.value=item.id;editButton.after(lifecycleButton);lifecycleButton.after(historyButton);}};
async function setQuestionRetired(questionId,retired){try{const response=await fetch('/api/exams/'+encodeURIComponent(activeExam)+'/questions/'+encodeURIComponent(questionId)+'/lifecycle',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({retired})});const data=await response.json();if(!response.ok)throw new Error(data.error||'question lifecycle update failed');await refreshExamWorkspace(activeExam);toast(retired?(appLang==='en'?'Question retired. Past attempts are preserved.':'\u9898\u76ee\u5df2\u4e0b\u67b6\uff0c\u5386\u53f2\u7b54\u9898\u4f1a\u4fdd\u7559\u3002'):(appLang==='en'?'Question restored as a draft; review it before practice.':'\u9898\u76ee\u5df2\u6062\u590d\u4e3a\u8349\u7a3f\uff0c\u9700\u91cd\u65b0\u5ba1\u6838\u540e\u624d\u80fd\u7ec3\u4e60\u3002'));await loadQuestionManager();}catch(error){bubble(appLang==='en'?'Could not update the question status.':'\u6682\u65f6\u65e0\u6cd5\u66f4\u65b0\u9898\u76ee\u72b6\u6001\u3002');}}
async function showQuestionHistory(questionId){try{const response=await fetch('/api/exams/'+encodeURIComponent(activeExam)+'/questions/'+encodeURIComponent(questionId)+'/versions');const data=await response.json();if(!response.ok)throw new Error('history unavailable');const panel=document.createElement('section');panel.className='chat-card';panel.style.cssText='background:#fff;border:1px solid var(--line);box-shadow:var(--shadow);max-width:100%;margin:10px 0';panel.innerHTML=`<b>${appLang==='en'?'Question version history':'\u9898\u76ee\u7248\u672c\u8bb0\u5f55'}</b>${(data.versions||[]).map(version=>`<article style="border-top:1px solid var(--line);margin-top:9px;padding-top:8px"><strong>${appLang==='en'?'Version ':'\u7248\u672c '}${version.version}${version.current?(appLang==='en'?' | current':' | \u5f53\u524d'):(appLang==='en'?' | superseded':' | \u5df2\u66ff\u4ee3')}</strong><div class="small">${appLang==='en'?'Review: ':'\u5ba1\u6838\uff1a'}${version.review_status==='reviewed'?(appLang==='en'?'Reviewed':'\u5df2\u5ba1\u6838'):(appLang==='en'?'Draft':'\u8349\u7a3f')}${version.retired_at?(appLang==='en'?' | retired':' | \u5df2\u4e0b\u67b6'):''}${version.superseded_at?' | '+version.superseded_at:''}</div><div class="version-review-events"></div><div>${appLang==='en'?'Source: ':'\u6765\u6e90\uff1a'}<span data-no-translate>${escapeHtml(version.source||'')}</span></div><p><b>${appLang==='en'?'Question':'\u9898\u76ee'}</b><br><span data-no-translate>${escapeHtml(version.prompt)}</span></p><p><b>${appLang==='en'?'Hints':'\u63d0\u793a'}</b><br>${(version.hints||[]).length?version.hints.map((hint,index)=>`<div>${index+1}. <span data-no-translate>${escapeHtml(hint)}</span></div>`).join(''):(appLang==='en'?'No hints provided.':'\u672a\u63d0\u4f9b\u63d0\u793a\u3002')}</p><div>${(version.options||[]).map((option,index)=>`<div>${String.fromCharCode(65+index)}. <span data-no-translate>${escapeHtml(option)}</span></div>`).join('')}</div><p><b>${appLang==='en'?'Explanation':'\u89e3\u6790'}</b><br><span data-no-translate>${escapeHtml(version.explanation)}</span></p></article>`).join('')}<button class="soft-btn" data-chat="managequestions">${appLang==='en'?'Back to question bank':'\u8fd4\u56de\u9898\u5e93\u7ba1\u7406'}</button>`;const reviewCheckNames={prompt_and_options:appLang==='en'?'Prompt and options':'\u9898\u5e72\u4e0e\u9009\u9879',correct_answer:appLang==='en'?'Correct answer':'\u6b63\u786e\u7b54\u6848',explanation:appLang==='en'?'Explanation':'\u6807\u51c6\u89e3\u6790',source_and_permissions:appLang==='en'?'Source and permissions':'\u9898\u76ee\u6765\u6e90\u4e0e\u4f7f\u7528\u8bb8\u53ef',age_appropriate:appLang==='en'?'Age suitability':'\u5e74\u9f84\u9002\u5b9c\u6027'};panel.querySelectorAll('.version-review-events').forEach((box,index)=>{const version=(data.versions||[])[index];box.innerHTML=(version?.review_events||[]).map(event=>'<div class="small">'+(appLang==='en'?'Review checklist':'\u5ba1\u6838\u6838\u5bf9\u9879')+' · '+escapeHtml(event.reviewed_at)+': '+Object.keys(event.checklist||{}).map(key=>reviewCheckNames[key]||key).join(', ')+'</div>').join('');});document.querySelector('#chatBody').appendChild(panel);document.querySelector('#chatBody').scrollTop=99999;}catch(error){bubble(appLang==='en'?'Could not load question history.':'\u6682\u65f6\u65e0\u6cd5\u8bfb\u53d6\u9898\u76ee\u7248\u672c\u3002');}}
const handleChatBeforeQuestionLifecycle=handleChat;
handleChat=async function(action,value){if(action==='retirequestion'){await setQuestionRetired(value,true);return;}if(action==='restorequestion'){await setQuestionRetired(value,false);return;}return handleChatBeforeQuestionLifecycle(action,value);};
const handleChatBeforeQuestionHistory=handleChat;handleChat=async function(action,value){if(action==='questionhistory'){await showQuestionHistory(value);return;}return handleChatBeforeQuestionHistory(action,value);};
Object.assign(translations,{'\u5ba1\u6838\u6e05\u5355':'Review checklist','\u8bf7\u6838\u5bf9\u9898\u5e72\u4e0e\u6240\u6709\u9009\u9879\uff0c\u786e\u8ba4\u8868\u8ff0\u5b8c\u6574\u6e05\u6670':'Confirm the prompt and all options are complete and clear.','\u72ec\u7acb\u786e\u8ba4\u53ea\u6709\u4e00\u4e2a\u6b63\u786e\u7b54\u6848':'Independently confirm there is exactly one correct answer.','\u786e\u8ba4\u6807\u51c6\u89e3\u6790\u652f\u6301\u6240\u6807\u7b54\u6848':'Confirm the standard explanation supports the marked answer.','\u68c0\u67e5\u9898\u76ee\u6765\u6e90\u53ca\u4f7f\u7528\u8bb8\u53ef':'Check the source and usage permissions.','\u786e\u8ba4\u77e5\u8bc6\u70b9\u3001\u96be\u5ea6\u4e0e\u5e74\u9f84\u9002\u5b9c':'Confirm the skill, difficulty and age suitability.'});
let questionTextScale=Number(localStorage.getItem('ocQuestionTextScale')||1);if(!Number.isFinite(questionTextScale)||questionTextScale<0.8||questionTextScale>1.4)questionTextScale=1;
function localizeQuestionTextControls(){const en=appLang==='en',label=document.querySelector('#questionTextSizeLabel'),smaller=document.querySelector('#questionTextSmaller'),larger=document.querySelector('#questionTextLarger');if(label)label.textContent=en?'Question text size':'题目文字大小';if(smaller)smaller.setAttribute('aria-label',en?'Decrease question text size':'缩小题目文字');if(larger)larger.setAttribute('aria-label',en?'Increase question text size':'放大题目文字');}
function applyQuestionTextScale(){const card=document.querySelector('#quizRoot .quiz');if(!card)return;card.style.setProperty('--question-text-scale',String(questionTextScale));const nodes=[card,...card.querySelectorAll('*')];for(const node of nodes){if(!node.dataset.questionBaseFontSize)node.dataset.questionBaseFontSize=getComputedStyle(node).fontSize;}for(const node of nodes)node.style.fontSize=`calc(${node.dataset.questionBaseFontSize} * var(--question-text-scale))`;}
const questionTextObserver=new MutationObserver(()=>applyQuestionTextScale());questionTextObserver.observe(document.querySelector('#quizRoot'),{childList:true,subtree:true});
document.querySelector('#questionTextSmaller').onclick=()=>{questionTextScale=Math.max(0.8,Math.round((questionTextScale-0.1)*10)/10);localStorage.setItem('ocQuestionTextScale',String(questionTextScale));applyQuestionTextScale();};
document.querySelector('#questionTextLarger').onclick=()=>{questionTextScale=Math.min(1.4,Math.round((questionTextScale+0.1)*10)/10);localStorage.setItem('ocQuestionTextScale',String(questionTextScale));applyQuestionTextScale();};
localizeQuestionTextControls();const toggleLanguageBeforeQuestionText=toggleLanguage;toggleLanguage=async function(){await toggleLanguageBeforeQuestionText();localizeQuestionTextControls();};

const chatMenuBeforeBackup=chatMenu;chatMenu=function(showGreeting=true){chatMenuBeforeBackup(showGreeting);if(chatRole!=='parent')return;const box=document.querySelector('#chatBody .chat-options:last-child');if(!box)return;const button=document.createElement('button');button.textContent=appLang==='en'?'Download learning data backup':'下载学习数据备份';button.dataset.chat='downloadbackup';box.appendChild(button);};
const handleChatBeforeBackup=handleChat;handleChat=async function(action,value){if(action==='downloadbackup'){const link=document.createElement('a');link.href='/api/backup';link.download='oc-learning-backup.sqlite3';document.body.appendChild(link);link.click();link.remove();bubble(appLang==='en'?'Backup download started.':'已开始下载学习数据备份。');return;}return handleChatBeforeBackup(action,value);};
const toggleLanguageBeforeBackup=toggleLanguage;toggleLanguage=async function(){await toggleLanguageBeforeBackup();const button=document.querySelector('[data-chat="downloadbackup"]');if(button)button.textContent=appLang==='en'?'Download learning data backup':'下载学习数据备份';};

const renderHomeBeforeResetVisibility=renderHome;
renderHome=function(...args){renderHomeBeforeResetVisibility(...args);const resetButton=document.querySelector('#resetBtn');if(resetButton)resetButton.hidden=userMode!=='parent';};
document.querySelector('#resetBtn').onclick=async()=>{
  const profile=examProfiles.find(item=>item.id===activeExam);
  const message=appLang==='en'
    ?`Delete all answer history for ${profile?.name||'this exam'}? This removes answers and error tags only. Study plans and the question bank will remain.`
    :`确定删除“${profile?.name||'当前考试'}”的全部答题记录吗？这只会删除作答和错因，学习计划与题库会保留。`;
  if(!window.confirm(message))return;
  const button=document.querySelector('#resetBtn');button.disabled=true;
  try{
    const response=await fetch('/api/progress?exam_id='+encodeURIComponent(activeExam),{method:'DELETE'});
    if(!response.ok)throw new Error('reset failed');
    state.scores={};state.scoreQuestionIds={};state.done={};mistakesCache=[];
    renderHome();
    toast(appLang==='en'?'Answer history cleared for this exam.':'已清除当前考试的答题记录。');
  }catch(error){
    toast(appLang==='en'?'Could not clear answer history. Check that the app server is running.':'暂时无法清除答题记录，请确认 App 服务仍在运行。');
  }finally{button.disabled=false;}
};

Object.assign(translations,{
  '篇章结构与顺序':'Text structure and sequence',
  '图形与周长':'Shapes and perimeter',
  '分类与共同特征':'Classification and common features',
  '诊断完成！':'Diagnostic complete!',
  '练习完成！':'Practice complete!',
  '你认真思考的样子真棒。知识点状态会随着练习慢慢变得更准确。':'Great thinking! Your skill status becomes more accurate as you practise.',
  '回到知识点地图':'Back to the skill map',
  '答对啦！':'Correct!',
  '再想一想～':'Not quite. Try again next time.',
  '看懂思路后继续':'Continue when ready',
  '选一个你觉得合适的答案':'Choose the answer you think is right',
  '继续 →':'Continue →',
  '查看提示':'Show hint',
  '提示已全部显示':'All hints shown',
  '换一种讲法（AI）':'Try another explanation (AI)',
  '提示':'Hint',
  '标准解析':'Standard explanation',
  '正确答案':'Correct answer',
  '已完成':'Completed',
  '练习完成':'Practice complete'
});

let reviewQuestionEditorReturnId=null;
const showReviewQuestionBeforeDirectEdit=showReviewQuestion;
showReviewQuestion=function(questionId){
  showReviewQuestionBeforeDirectEdit(questionId);
  const menu=document.querySelector('.chat-options:last-child');
  if(!menu)return;
  const button=document.createElement('button');
  const label=appLang==='en'?'Edit this question':'编辑这道题';
  button.dataset.i18nSource=label;
  button.dataset.chat='reviewedit';
  button.dataset.value=questionId;
  button.textContent=tr(label);
  menu.insertBefore(button,menu.firstChild);
  button.focus({preventScroll:true});
};
const handleChatBeforeDirectReviewEdit=handleChat;
handleChat=function(action,value){
  if(action==='reviewedit'){
    const question=reviewQueueItems.find(item=>item.id===value);
    if(question){
      reviewQuestionEditorReturnId=value;
      questionManagerItems=reviewQueueItems;
      const panel=[...document.querySelectorAll('.review-checklist')]
        .find(node=>node.dataset.questionId===value)?.closest('.chat-card');
      panel?.remove();
      openQuestionEditor(question);
    }
    return;
  }
  return handleChatBeforeDirectReviewEdit(action,value);
};

const renderSkillsBeforeEmptyCatalogHint=renderSkills;
renderSkills=function(...args){
  renderSkillsBeforeEmptyCatalogHint(...args);
  const skills=subjects[currentSubject]?.skills||[];
  const grid=document.querySelector('#skillGrid');
  if(!grid)return;
  for(const button of grid.querySelectorAll('[data-skill]')){
    const skill=skills.find(item=>item.id===button.dataset.skill);
    if(skill&&!skill.questions.length){
      button.disabled=true;
      button.textContent=appLang==='en'?'Awaiting review':'等待题目审核';
      button.setAttribute('aria-label',button.textContent);
    }
  }
  if(skills.length&&!skills.some(skill=>skill.questions.length)){
    const notice=document.createElement('p');
    notice.className='empty';
    notice.textContent=appLang==='en'
      ?'No approved questions yet. Ask a parent to review the drafts before practice.'
      :'目前还没有审核通过的题目。请家长先审核草稿，再开始练习。';
    grid.prepend(notice);
  }
};

const startBeforeEmptyQueueGuard=start;
start=function(sub,selectedSkills,kind,count=1,planId=null){
  const available=(selectedSkills||[]).some(id=>subjects[sub]?.skills.find(skill=>skill.id===id)?.questions.length);
  if(!available){
    currentPlanId=null;
    const en=appLang==='en';
    bubble(kind==='plan'
      ?(en?'This plan has no approved questions yet. It will stay pending until questions are reviewed.':'这个计划暂时没有已审核题目，会保留为待完成状态。家长审核题目后再开始。')
      :(en?'There are no approved questions for this practice yet. A parent can review drafts first.':'目前没有可练习的已审核题目。家长可以先审核草稿题。'));
    choices(chatRole==='parent'
      ?[[en?'Review draft questions':'审核草稿题','reviewqueue'],[en?'Back to start':'回到开始','menu']]
      :[[en?'Switch to parent mode':'切换到家长模式','role','parent'],[en?'Back to start':'回到开始','menu']]);
    return;
  }
  return startBeforeEmptyQueueGuard(sub,selectedSkills,kind,count,planId);
};

// Keep the home screen focused on conversation; choices appear only when a task needs them.
async function extractQuestionFromFile(file){
  const allowed=/\.(pdf|doc|docx|png|jpe?g|webp)$/i;
  if(!allowed.test(file.name)){bubble('请选择 Word、PDF 或 PNG/JPG/WEBP 图片文件。');return;}
  if(file.size<1||file.size>8*1024*1024){bubble('文件大小需在 8 MB 以内。');return;}
  bubble(file.name,'user');
  bubble('文件会发送到 AI 服务进行识别。App 不会保存原文件；Word 文档中的图片或图表请先另存为 PDF。');
  try{
    const dataUrl=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error('file_read_failed'));reader.readAsDataURL(file);});
    const response=await fetch('/api/ai/extract-question',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({exam_profile_id:activeExam,filename:file.name,data_base64:String(dataUrl).split(',')[1]||''})});
    const data=await response.json();
    if(!response.ok){const errors={ai_not_configured:'尚未配置 OPENAI_API_KEY。请先在启动 App 的终端设置 API key。',ai_authentication_failed:'AI API key 无效，请检查服务器环境变量。',ai_rate_limited:'AI 服务暂时达到调用限制，请稍后重试。',ai_unavailable:'暂时无法连接 AI 服务，请检查网络后重试。',unsupported_file_type:'暂不支持这种文件类型。',invalid_file_size:'文件过大，请选择 8 MB 以内的文件。'};throw new Error(errors[data.error]||'文件识别失败，请稍后重试。');}
    const question=data.question;
    if(!question)throw new Error('AI 没有识别到题目，请尝试更清晰的文件或图片。');
    const uncertaintyNotes=question.uncertainties||[];
    bubble('AI 已提取一道题，请逐项核对并修正后再保存为草稿。'+(uncertaintyNotes.length?'\n需要注意：'+uncertaintyNotes.join('；'):''));
    openQuestionEditor();
    const form=document.querySelector('.question-editor');
    if(!form)return;
    form.elements.subject_name.value=question.subject_name||'';
    form.elements.skill_name.value=question.skill_name||'';
    form.elements.level.value=String(question.level??0);
    form.elements.difficulty.value=['基础','进阶','挑战'][question.level??0];
    form.elements.prompt.value=question.prompt||'';
    form.elements.hint1.value=question.hints?.[0]||'';
    form.elements.hint2.value=question.hints?.[1]||'';
    form.elements.explanation.value=question.explanation||'';
    form.elements.source.value=question.source||('AI 提取自文件：'+file.name+'（待核对）');
    form.elements.rights_status.value='unknown';
    const optionInputs=[...form.querySelectorAll('[name="option"]')];
    optionInputs.forEach((input,index)=>input.value=question.options?.[index]||'');
    const correctRadios=[...form.querySelectorAll('[name="correct"]')];
    correctRadios.forEach(radio=>{radio.checked=Number(radio.value)===question.correct_index&&question.correct_index>=0;});
    form.insertAdjacentHTML('afterbegin','<p class="small" style="background:#fff8df;padding:10px;border-radius:10px">AI 提取草稿：请核对题干、选项、答案、解析和使用许可。答案不确定时请自行选择正确答案；确认后只保存为待审核草稿。</p>');
  }catch(error){bubble(error.message||'识别失败，请检查文件后重试。');}
}
questionFileUpload.addEventListener('change',()=>{const file=questionFileUpload.files?.[0];questionFileUpload.value='';if(file)extractQuestionFromFile(file);});
const handleChatBeforeQuestionFile=handleChat;
handleChat=function(action,value){
  if(action==='extractquestion'){
    if(chatRole!=='parent'){bubble('上传和整理题目请先切换到家长模式。');return;}
    questionFileUpload.value='';questionFileUpload.click();return;
  }
  return handleChatBeforeQuestionFile(action,value);
};
const chatMenuBeforeConversationHome=chatMenu;
chatMenu=function(showGreeting=true){
  document.querySelectorAll('#chatBody .chat-options').forEach(node=>node.remove());
  if(!showGreeting)return;
  bubble(chatRole==='parent'
    ?(appLang==='en'?'Hi! Tell me what you would like to do for your child.':'家长你好，告诉我你想为孩子做什么。')
    :(appLang==='en'?'Hi! Tell me what you would like to study today.':'你好，告诉我今天想学什么。'));
};
chatStart=function(){
  document.querySelector('#chatBody').innerHTML='';
  chatMenu(true);
  updateRoleModeButton();
  const input=document.querySelector('#chatText');
  input.disabled=false;input.readOnly=false;
  requestAnimationFrame(()=>input.focus());
};
function updateRoleModeButton(){
  const button=document.querySelector('#roleModeToggle');
  if(!button)return;
  button.textContent=chatRole==='parent'
    ?(appLang==='en'?'Switch to student mode':'切换到学生模式')
    :(appLang==='en'?'Switch to parent mode':'切换到家长模式');
  button.setAttribute('aria-label',appLang==='en'?'Switch to '+(chatRole==='parent'?'student':'parent')+' mode':'切换到'+(chatRole==='parent'?'学生':'家长')+'模式');
}
document.querySelector('#roleModeToggle').addEventListener('click',()=>{
  const next=chatRole==='parent'?'student':'parent';
  chatRole=next;userMode=next;localStorage.setItem('ocUserMode',next);
  updateRoleModeButton();renderHome();
  bubble(next==='parent'?'已切换到家长模式。你可以直接告诉我想安排计划、查看进度或审核题目。':'已切换到学生模式。你可以直接告诉我想练习什么、复习错题或开始计划。','user');
  chatMenu(true);
});
const conversationalSendChatText=sendChatText;
sendChatText=function(){
  const input=document.querySelector('#chatText'),message=input.value.trim();
  if(!message)return;
  const text=message.toLowerCase();
  const patterns=[
    [/timed practice|timer|限时练习|计时挑战/,'timed'],
    [/上传.*(题|文件)|文件.*(题|识别)|识别.*文件|从文件.*题|题目.*(pdf|word|图片)|pdf.*题|word.*题|图片.*题/i,'extractquestion'],
    [/review.*question|审核.*题|题目审核|审核题库/,'reviewqueue'],
    [/新增题目|添加题目|手动录入/,'newquestion'],
    [/manage.*question|题库管理|管理题库|编辑题目|新增题目/,'managequestions'],
    [/import.*question|导入.*题库|更新题库/,'importcatalog'],
    [/manage plans|cancel plan|计划管理|取消计划|删除计划/,'manageplans'],
    [/start.*plan|planned practice|开始计划|计划中的练习/,'startplan'],
    [/mistake|wrong answer|错题|复习错误/,'mistakes'],
    [/diagnos|诊断|测一测/,'diagnose'],
    [/progress|report|进度|报告|成绩/,'progress'],
    [/date|calendar|日期|日历/,'dates'],
    [/exam|考试档案|切换考试|考试/,'exams'],
    [/plan|安排|计划/,'assign'],
    [/practice|practise|question|练习|做题|科目/,'map']
  ];
  let action=null;
  for(const [pattern,name] of patterns)if(pattern.test(text)){action=name;break;}
  if(!action){
    const match=Object.entries(subjects).find(([,subject])=>text.includes(subject.name.toLowerCase()));
    if(match)action='map';
  }
  if(!action&&/^(hi|hello|hey|你好|您好|嗨)[\s!！,，。]*$/i.test(message)){
    input.value='';bubble(message,'user');
    bubble(appLang==='en'?'Hi! What would you like to do today? You can start practising, make a study plan, or check progress.':'你好！今天想做什么？可以开始练习、安排学习计划，或者看看学习进度。');
    choices([[appLang==='en'?'Start practising':'开始练习','map'],[appLang==='en'?'Make a study plan':'安排学习计划','assign'],[appLang==='en'?'Check progress':'查看学习进度','progress']]);
    return;
  }
  if(!action){
    input.value='';bubble(message,'user');
    bubble(appLang==='en'?'I can help with this app’s study features: practice, plans, progress, or question uploads. What would you like to do?':'我目前只处理这款 App 的学习功能，例如练习、计划、进度和题目整理。你想先做什么？');
    choices([[appLang==='en'?'Start practising':'开始练习','map'],[appLang==='en'?'Make a study plan':'安排学习计划','assign'],[appLang==='en'?'Check progress':'查看学习进度','progress']]);
    return;
  }
  input.value='';bubble(message,'user');handleChat(action);
};
document.querySelector('#chatSend').onclick=sendChatText;
document.querySelector('#chatText').onkeydown=event=>{
  if(event.key==='Enter'&&!event.isComposing){event.preventDefault();sendChatText();}
};
const refreshRoleModeAfterLanguage=toggleLanguage;
toggleLanguage=async function(){await refreshRoleModeAfterLanguage();updateRoleModeButton();};
updateRoleModeButton();
