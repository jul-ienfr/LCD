import { traductionsSite } from "../src/lib/i18n-site";
for (const l of ["fr","en","es","it","de","nl"]) console.log(l, JSON.stringify(traductionsSite(l)));
