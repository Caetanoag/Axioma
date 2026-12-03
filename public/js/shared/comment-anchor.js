var l=(e,t)=>{let r=1,i=1;for(let n=e.indexOf(`
`);n!==-1;n=e.indexOf(`
`,n+1))if(i++,n<t)r++;return{lineNumber:r,lineCount:i}};export{l as commentAnchor};
