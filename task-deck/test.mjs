import test from 'node:test'
import assert from 'node:assert/strict'
import {issue,parseLink,reference,forward} from './logic.ts'
test('Задача из ветки и приоритет заголовка',()=>{
 assert.equal(issue(null,'feature/abc-340_timer'),'ABC-340')
 assert.equal(issue('DEV-1 сборка','QA-2'),'DEV-1')
 assert.equal(issue('main'),'')
})
test('Ссылки на сообщения BB',()=>{
 for(const link of [reference('thr_x',42),'/projects/proj_a/threads/thr_x#msg=42','https://bb.local/projects/proj_a/threads/thr_x?msg=42']){
 assert.deepEqual(parseLink(link),{threadId:'thr_x',seq:42})}
 for(const bad of ['@thread:thr_x','@thread:thr_x#msg=0','@thread:thr_x#msg=2 extra'])assert.throws(()=>parseLink(bad))
})
test('Цитата только по выбору',()=>{
 assert.equal(forward('ref','',''),'ref')
 assert.equal(forward('ref',' OK ','a\nb'),'OK\n\nref\n\n> a\n> b')
})

import {folderTree,canPlace} from './folders.ts'
const sections=['Release','Android','QA','iOS'].map(name=>({id:name,name}))
test('Вложенность, порядок, перенос и защита от циклов',()=>{
 const p={'parent:QA':'Android','parent:Android':'Release'}
 const tree=folderTree(sections,p)
 assert.equal(tree[2].path,'Release / Android / QA')
 assert.equal(canPlace(tree,'Release','QA'),false)
 assert.equal(canPlace(tree,'QA','QA'),false)
 assert.equal(canPlace(tree,'Android','iOS'),true)
 assert.equal(canPlace(tree,'QA',''),true)
 assert.equal(folderTree(sections,{...p,'parent:Android':'iOS'}).at(-1).path,'iOS / Android / QA')
})
test('Удалённый родитель и повреждённые связи не скрывают папки',()=>{
 const tree=folderTree(sections,{'parent:Release':'missing','parent:iOS':'Android','parent:Android':'iOS'})
 assert.equal(tree[0].parent,'')
 assert.deepEqual(new Set(tree.map(x=>x.id)),new Set(sections.map(x=>x.id)))
 assert.equal(tree.length,sections.length)
})

import {taskTarget} from './logic.ts'
test('Переход в Jira по ключу, ветке и прямой ссылке',()=>{
 const base='https://jira.example.org/'
 assert.equal(taskTarget('qa-12',base,'QA-9').href,base+'browse/QA-12')
 assert.equal(taskTarget('',base,'feature/dev-8').href,base+'browse/DEV-8')
 assert.equal(taskTarget('https://test.example.org/jira/browse/ABC-4?x=y#comment',base).href,'https://test.example.org/jira/browse/ABC-4')
 assert.equal(taskTarget('https://user:pass@example.org/browse/ABC-4',base).href,'')
 assert.equal(taskTarget('QA-9','').href,'')
})
