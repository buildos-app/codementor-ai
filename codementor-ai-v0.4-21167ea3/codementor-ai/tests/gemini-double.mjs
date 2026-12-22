// Imported by the browser test server only. Never used by production.
const upstream=globalThis.fetch;
globalThis.fetch=async(input,init)=>{
 const address=input instanceof Request?input.url:String(input);
 if(!address.startsWith('https://generativelanguage.googleapis.com/'))return upstream(input,init);
 const body=JSON.parse(init.body);
 const source=JSON.parse(body.contents[0].parts[0].text);
 const response=source.sourceExcerpts?{questions:Array.from({length:3},(_,i)=>({kind:'Multiple choice',prompt:`Fixture question ${i+1}: What is shown by this code?`,options:['A defaulted constructor','A static variable','A destructor'],correct:0,explanation:'The syntax defaults the class constructor.',topic:'Constructors',reference:{id:1,quote:'Counter() = default;'}}))}:source.mode==='general'?{kind:'general',answer:'Test provider: a constructor initializes an instance.',citations:[]}:{kind:'lecture',answer:'Test provider: Counter has an explicitly defaulted default constructor.',citations:[{id:1,quote:'Counter() = default;'}]};
 return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(response)}]}}]});
};
