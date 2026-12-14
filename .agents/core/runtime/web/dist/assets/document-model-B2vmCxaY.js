function e(e,t){let n=0,r=0;for(;r<e.length&&n<t;)e[r]===`\r`&&e[r+1]===`
`&&r++,r++,n++;return r}function t(t,n){let r=t.includes(`\r
`)?`\r
`:`
`,i=t;for(let a of[...n].reverse())i=i.slice(0,e(t,a.from))+a.insert.replace(/\r\n?|\n/g,`
`).replace(/\n/g,r)+i.slice(e(t,a.to));return i}function n(e,t){if(/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(t)||t.startsWith(`/`))return null;try{let[n,r=``]=t.split(`#`),i=e.split(`/`);if(n&&i.pop(),n){for(let e of decodeURIComponent(n).split(`/`))if(e&&e!==`.`){if(e===`..`){if(!i.length)return null;i.pop()}else i.push(e)}}return{path:i.join(`/`),hash:decodeURIComponent(r)}}catch{return null}}var r=e=>e.trim().toLocaleLowerCase().replace(/[^\p{L}\p{N}_\s-]/gu,``).replace(/\s+/g,`-`);export{r as n,n as r,t};