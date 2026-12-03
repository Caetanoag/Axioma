var a=(t,e=Date.now())=>{if(t.accepted_at!==null)return"Accepted";return Date.parse(t.expires_at)>e?"Pending":"Expired"};export{a as invitationState};
