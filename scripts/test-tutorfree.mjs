import { pickRandom, recentWrong, correctText } from '../assets/js/freecore.js';
let p=0,f=0; const ok=(c,m)=>{c?p++:(f++,console.log('FAIL',m))};
ok(pickRandom([1,2,3,4,5,6,7],3).length===3,'pick n');
ok(pickRandom([1,2],5).length===2,'pick small');
const at=[{quizId:'q',questionId:'a',correct:false},{quizId:'q',questionId:'b',correct:false},{quizId:'q',questionId:'a',correct:true},{quizId:'q',questionId:'c',correct:false},{quizId:'q',questionId:'b',correct:false}];
const w=recentWrong(at,6); ok(w.map(x=>x.questionId).join()==='b,c','recent wrong dedupe and later-correct excluded: '+w.map(x=>x.questionId));
ok(correctText({type:'mcq',choices:['x','y'],answer:1})==='y','mcq'); ok(correctText({type:'tf',answer:false})==='خطأ','tf'); ok(correctText({type:'written',modelAnswer:'m'})==='m','w');
console.log(`tutorfree tests: ${p} passed, ${f} failed`);
