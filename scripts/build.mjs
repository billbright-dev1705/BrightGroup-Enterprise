import {mkdir,cp} from "node:fs/promises";
await mkdir("public",{recursive:true});
const files=["index.html","brightdesk.html","brightbilling.html","help.html","workspace.css","billing-setup.html","billing-dashboard.html","billing-dashboard.js","billing-dashboard.css","employees.html","accounts.css","client.js","employee.js","counter.html","counter.css","counter.js","error.html","billing-sample.js","billing-setup.js","billing-setup.css","robots.txt","assets","apps"];
for(const file of files)await cp(file,"public/"+file,{recursive:true});
