// Local change inventory for a human reviewer. Use the merge base, including
// staged, unstaged and non-ignored new files. Never read or transmit their contents.
import {execFileSync} from 'node:child_process'
import {existsSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const git=(...args)=>execFileSync('git', ['-c','core.safecrlf=false',...args],{encoding:'utf8',windowsHide:true}).trimEnd()
const resolve=ref=>git('rev-parse','--verify','--end-of-options',ref+'^{commit}')
const base=resolve(process.env.NEX_REVIEW_BASE||'main')
const head=resolve('HEAD'),start=git('merge-base',base,head)
const names=(...args)=>git(...args).split('\0').filter(Boolean)
const committed=names('diff','--no-renames','--name-only','-z',start,head,'--')
const working=names('diff','--no-renames','--name-only','-z',head,'--')
const untracked=names('ls-files','--others','--exclude-standard','-z')
const files=[...new Set([...committed,...working,...untracked])].sort()
console.log('Review base',base,'\nMerge base',start,'\nHEAD',head)
console.log(committed.length,'committed paths,',working.length,'working tree changes,',untracked.length,'new paths')
const groups=[
  ['Identity, agent and external data',/^(agent\/|lib\/agent\.js|ui\/Agent\.jsx|server\.mjs|team\.mjs|ollama\.mjs)/],
  ['Persistence, backup and offline access',/^(storage|protection|recovery|backup|lib\/offline|public\/sw|ui\/Sync)\./],
  ['Distribution and public site',/^(\.github\/|windows\/|public\/|package|Docker|compose|build-|download|tree|preview-site|verify-site|vercel|vite|launch|start|make-demo|\.dockerignore)/],
  ['Regression tests and documentation',/^(tests\/|security-review\.mjs)|\.(md|txt|pdf)$/i],
  ['Application and other changes',/.*/]
]
for(const [group,pattern] of groups){
  const paths=files.filter(file=>groups.find(([,re])=>re.test(file))[1]===pattern)
  if(paths.length)console.log('\n'+group+'\n'+paths.map(p=>'  '+JSON.stringify(p)).join('\n'))
}
git('diff','--check',start,'--')
for(const name of ['THREAT_MODEL.md','SECURITY-REVIEW.md','tests/agent.test.mjs','tests/browser.mjs'])assert.ok(existsSync(name),name)
const lock=JSON.parse(readFileSync('package-lock.json','utf8'))
for(const [name,pkg] of Object.entries(lock.packages)){
  if(!name)continue
  assert.equal(new URL(pkg.resolved).origin,'https://registry.npmjs.org',name)
  assert.match(pkg.integrity,/^sha512-/,name)
}
console.log('\nLockfile origins and integrity metadata checked. Review the listed changes against THREAT_MODEL.md.')
