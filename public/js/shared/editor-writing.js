function a(e,t,n,r){if(!r&&t===n)return{from:t,to:n,text:"  ",start:t+2,end:n+2};let c=t===0?0:e.lastIndexOf(`
`,t-1)+1,l=n>t&&e[n-1]===`
`?n-1:n,x=e.indexOf(`
`,l),f=x<0?e.length:x,m=c,i=t,u=n,p=e.slice(c,f).split(`
`).map((o)=>{let b=r?o.match(/^(?:\t| {1,2})/)?.[0].length??0:0,s=(h)=>{if(r)return-Math.min(b,Math.max(0,h-m));return h>=m?2:0};return i+=s(t),u+=s(n),m+=o.length+1,r?o.slice(b):`  ${o}`}).join(`
`);return{from:c,to:f,text:p,start:i,end:u}}function g(e,t,n){let r=Math.max(0,e+(n?-1:1));return r<t?r:void 0}export{a as indentLatexSelection,g as nextSnippetStop};
