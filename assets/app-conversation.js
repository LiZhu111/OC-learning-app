function mainConversationChoices(){
  const en=appLang==='en';
  if(activeExam!=='oc'&&!Object.keys(subjects||{}).length){
    return chatRole==='parent'
      ?[[en?'Manage or add questions':'管理或添加题目','managequestions'],[en?'Import a question bank':'导入题库','importcatalog'],[en?'Switch exam':'切换考试','exams']]
      :[[en?'Switch exam':'切换考试','exams']];
  }
  return chatRole==='parent'
    ?[[en?'Start practice':'开始练习','map'],[en?'Make a study plan':'安排学习计划','assign'],[en?'Diagnose a subject':'诊断科目','diagnose'],[en?'View progress':'查看学习进度','progress'],[en?'Manage or add questions':'管理或添加题目','managequestions'],[en?'Add questions from a file':'从文件添加题目','extractquestion'],[en?'Review draft questions':'审核草稿题','reviewqueue']]
    :[[en?'Start practice':'开始练习','map'],[en?'Start a planned session':'开始计划中的练习','startplan'],[en?'Make a study plan':'安排学习计划','assign'],[en?'Review mistakes':'复习错题','mistakes'],[en?'Diagnose a subject':'诊断科目','diagnose'],[en?'View progress':'查看学习进度','progress']];
}

const choicesBeforeConversationIndexes=choices;
choices=function(items){
  choicesBeforeConversationIndexes(items);
  const buttons=document.querySelectorAll('#chatBody .chat-options:last-child button');
  buttons.forEach((button,index)=>{
    button.dataset.choiceIndex=String(index+1);
    button.prepend(document.createTextNode((index+1)+'. '));
  });
};

chatMenu=function(showGreeting=true){
  document.querySelectorAll('#chatBody .chat-options').forEach(node=>node.remove());
  if(showGreeting)bubble(chatRole==='parent'
    ?(appLang==='en'?'Hi! Choose a feature, or enter its number.':'你好！请选择一项功能，也可以直接输入编号。')
    :(appLang==='en'?'Hi! Choose what you would like to do, or enter its number.':'你好！请选择想做的事，也可以直接输入编号。'));
  choices(mainConversationChoices());
};

const handleChatBeforeConversationMap=handleChat;
handleChat=function(action,value){
  if(action==='map'){
    const entries=Object.entries(subjects||{});
    if(!entries.length){
      bubble(appLang==='en'?'There are no subjects in this exam profile yet.':'当前考试档案没有可选科目，请先检查题库或切换考试档案。');
      choices(chatRole==='parent'
        ?[[appLang==='en'?'Manage or add questions':'管理或添加题目','managequestions'],[appLang==='en'?'Import a question bank':'导入题库','importcatalog'],[appLang==='en'?'Switch exam':'切换考试','exams']]
        :[[appLang==='en'?'Switch exam':'切换考试','exams']]);
      return;
    }
    bubble(appLang==='en'
      ?'Choose a subject by number: '+entries.map(([,subject],index)=>(index+1)+'. '+subject.name).join('  ')
      :'请选择科目（输入编号或点击）：'+entries.map(([,subject],index)=>(index+1)+'. '+subject.name).join('  '));
    choices(entries.map(([id,subject])=>[subject.name,'openmap',id]));
    return;
  }
  return handleChatBeforeConversationMap(action,value);
};

const sendChatBeforeConversationIndexes=sendChatText;
sendChatText=function(){
  const input=document.querySelector('#chatText'),message=input.value.trim();
  if(!message)return;
  const currentChoices=[...document.querySelectorAll('#chatBody .chat-options:last-child button')];
  if(/^\d+$/.test(message)){
    const index=Number(message)-1;
    if(index>=0&&index<currentChoices.length){
      input.value='';
      if(currentChoices[index].disabled){
        bubble(appLang==='en'?'Complete the required checks on the page before choosing this option.':'请先完成页面上的必需核对项，再选择这个选项。');return;
      }
      currentChoices[index].click();return;
    }
    if(currentChoices.length){
      input.value='';bubble(message,'user');
      bubble(appLang==='en'
        ?'Please choose a number from 1 to '+currentChoices.length+'.'
        :'当前有 '+currentChoices.length+' 个选项，请输入 1 到 '+currentChoices.length+'，或点击选项。');
      return;
    }
  }
  if(/^(hi|hello|hey|你好|您好|嗨)[\s!！,，。]*$/i.test(message)){
    input.value='';bubble(message,'user');
    bubble(appLang==='en'?'Hi! Here are the main features. Choose one or enter its number.':'你好！这是 App 的主要功能，点击选项或输入编号即可开始。');
    choices(mainConversationChoices());return;
  }
  return sendChatBeforeConversationIndexes();
};
