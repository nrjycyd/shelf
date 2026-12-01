import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Search, Plus, PanelLeftClose, PanelLeftOpen, Sun, Moon, LayoutGrid, List, Star, Compass, Sparkles, Code2, Palette, BookOpen, Coffee, Settings2, ChevronRight, ArrowUpRight, Command, MoreHorizontal, SlidersHorizontal, Check, Globe, Github, Figma, Layers, Aperture, Box, Play, FileText, Zap, Bookmark, X, ChevronDown, ChevronUp } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Button } from './components/ui/button'
import { Dialog } from './components/ui/dialog'
import './styles.css'
import './polish.css'
import './typography.css'

type Site={id:string;name:string;description:string;url:string;category:string;subcategory?:string;color:string;symbol:string;icon?:LucideIcon;tag?:string}
const categories=[{name:'全部网站',icon:Compass},{name:'AI 助手',icon:Sparkles},{name:'开发工具',icon:Code2},{name:'常用工具',icon:Zap},{name:'素材资源',icon:Palette},{name:'社区资讯',icon:Globe},{name:'书籍期刊',icon:BookOpen},{name:'网盘云储',icon:Box},{name:'软件游戏',icon:Play},{name:'UED团队',icon:Layers}]
const subcategories:Record<string,string[]>={
 'AI 助手':['对话助手','智能搜索'],
 '开发工具':['代码托管','部署发布','开发文档'],
 '常用工具':['在线配色','Chrome插件','交互动效','图形创意','在线工具','界面设计'],
 '素材资源':['平面素材','LOGO设计','Mockup','PPT资源','Sketch资源','图标素材','UI资源','字体资源','摄影图库'],
 '社区资讯':['科技','社区资讯'],
 '书籍期刊':[], '网盘云储':[], '软件游戏':[], 'UED团队':[],
}
const siteSubcategories:Record<string,string>={chatgpt:'对话助手',claude:'对话助手',deepseek:'对话助手',perplexity:'智能搜索',github:'代码托管',vercel:'部署发布',stackoverflow:'社区资讯',mdn:'开发文档',figma:'界面设计',dribbble:'社区资讯',shadcn:'UI资源',notion:'在线工具',sspai:'科技',juejin:'社区资讯',bilibili:'社区资讯'}
function childCategory(site:Site){return site.subcategory||siteSubcategories[site.id]||'其他'}
const seed:Site[]=[
{id:'chatgpt',name:'ChatGPT',description:'从一个问题，开始更多可能',url:'https://chatgpt.com',category:'AI 助手',color:'#15836a',symbol:'',icon:Aperture,tag:'常用'},
{id:'claude',name:'Claude',description:'一起思考、写作与创造',url:'https://claude.ai',category:'AI 助手',color:'#b96f53',symbol:'',icon:Sparkles},
{id:'deepseek',name:'DeepSeek',description:'探索未至之境',url:'https://www.deepseek.com',category:'AI 助手',color:'#4b6bdf',symbol:'D'},
{id:'perplexity',name:'Perplexity',description:'带着好奇，寻找可靠的答案',url:'https://www.perplexity.ai',category:'AI 助手',color:'#26818b',symbol:'',icon:Layers},
{id:'github',name:'GitHub',description:'代码、开源与下一次灵感',url:'https://github.com',category:'开发工具',color:'#292c32',symbol:'',icon:Github,tag:'常用'},
{id:'vercel',name:'Vercel',description:'把你的想法发布到互联网',url:'https://vercel.com',category:'开发工具',color:'#17191d',symbol:'▲'},
{id:'stackoverflow',name:'Stack Overflow',description:'开发路上，总有人遇到过',url:'https://stackoverflow.com',category:'社区资讯',color:'#e4863b',symbol:'',icon:Code2},
{id:'mdn',name:'MDN Web Docs',description:'随手查阅的 Web 开发手册',url:'https://developer.mozilla.org/zh-CN',category:'开发工具',color:'#383a45',symbol:'M'},
{id:'figma',name:'Figma',description:'让设计想法，在这里成形',url:'https://figma.com',category:'常用工具',color:'#8863d5',symbol:'',icon:Figma,tag:'常用'},
{id:'dribbble',name:'Dribbble',description:'发现来自全球的设计灵感',url:'https://dribbble.com',category:'社区资讯',color:'#c65a85',symbol:'',icon:Globe},
{id:'notion',name:'Notion',description:'给想法一个井然有序的家',url:'https://notion.so',category:'常用工具',color:'#393b40',symbol:'N',tag:'常用'},
{id:'sspai',name:'少数派',description:'找到更适合自己的数字生活',url:'https://sspai.com',category:'社区资讯',color:'#ce4c42',symbol:'π'},
{id:'bilibili',name:'哔哩哔哩',description:'兴趣与热爱，总能在此相遇',url:'https://www.bilibili.com',category:'社区资讯',color:'#df7193',symbol:'',icon:Play},
{id:'douban',name:'豆瓣',description:'书影音里，发现生活的另一面',url:'https://www.douban.com',category:'书籍期刊',color:'#3c8f57',symbol:'豆'},
{id:'juejin',name:'稀土掘金',description:'与开发者分享每一次成长',url:'https://juejin.cn',category:'社区资讯',color:'#427bd6',symbol:'',icon:Layers},
{id:'shadcn',name:'shadcn/ui',description:'构建属于你的界面与组件',url:'https://ui.shadcn.com',category:'素材资源',color:'#35383e',symbol:'',icon:Box},
{"id": "coolors", "name": "Coolors", "description": "快速生成与收藏灵感配色", "url": "https://coolors.co", "category": "常用工具", "subcategory": "在线配色", "color": "#5a6de5", "symbol": "C"},
{"id": "adobecolor", "name": "Adobe Color", "description": "探索色彩组合与设计趋势", "url": "https://color.adobe.com", "category": "常用工具", "subcategory": "在线配色", "color": "#c54848", "symbol": "A"},
{"id": "chrome", "name": "Chrome 应用商店", "description": "发现浏览器扩展与效率工具", "url": "https://chromewebstore.google.com", "category": "常用工具", "subcategory": "Chrome插件", "color": "#458463", "symbol": "C"},
{"id": "gsap", "name": "GSAP", "description": "为网页构建流畅的交互动效", "url": "https://gsap.com", "category": "常用工具", "subcategory": "交互动效", "color": "#527d38", "symbol": "G"},
{"id": "undraw", "name": "unDraw", "description": "可自定义颜色的开源插画", "url": "https://undraw.co", "category": "常用工具", "subcategory": "图形创意", "color": "#7763ce", "symbol": "U"},
{"id": "squoosh", "name": "Squoosh", "description": "在浏览器中轻松压缩图片", "url": "https://squoosh.app", "category": "常用工具", "subcategory": "在线工具", "color": "#b85c8d", "symbol": "S"},
{"id": "iconify", "name": "Iconify", "description": "搜索与使用开源图标", "url": "https://iconify.design", "category": "素材资源", "subcategory": "图标素材", "color": "#516caa", "symbol": "I"},
{"id": "fonts", "name": "Google Fonts", "description": "为你的项目挑选合适字体", "url": "https://fonts.google.com", "category": "素材资源", "subcategory": "字体资源", "color": "#417fc0", "symbol": "F"},
{"id": "unsplash", "name": "Unsplash", "description": "来自全球创作者的摄影作品", "url": "https://unsplash.com", "category": "素材资源", "subcategory": "摄影图库", "color": "#333840", "symbol": "U"},
{"id": "pexels", "name": "Pexels", "description": "发现免费的摄影与视频素材", "url": "https://www.pexels.com", "category": "素材资源", "subcategory": "摄影图库", "color": "#338675", "symbol": "P"},
{"id": "one", "name": "OneDrive", "description": "随时访问你的文件与照片", "url": "https://onedrive.live.com", "category": "网盘云储", "subcategory": "", "color": "#3a81c3", "symbol": "O"},
{"id": "baidudisk", "name": "百度网盘", "description": "存储、分享和管理个人文件", "url": "https://pan.baidu.com", "category": "网盘云储", "subcategory": "", "color": "#447bdb", "symbol": "盘"},
{"id": "vscode", "name": "Visual Studio Code", "description": "轻量而强大的代码编辑器", "url": "https://code.visualstudio.com", "category": "软件游戏", "subcategory": "", "color": "#3e86bc", "symbol": "V"},
{"id": "snipaste", "name": "Snipaste", "description": "简单好用的截图与贴图工具", "url": "https://www.snipaste.com", "category": "软件游戏", "subcategory": "", "color": "#477fa4", "symbol": "S"},
{"id": "gdesign", "name": "Google Design", "description": "探索 Google 的设计实践", "url": "https://design.google", "category": "UED团队", "subcategory": "", "color": "#427bbd", "symbol": "G"},
{"id": "isux", "name": "腾讯 ISUX", "description": "社交产品的用户体验设计", "url": "https://isux.tencent.com", "category": "UED团队", "subcategory": "", "color": "#4875bb", "symbol": "I"},
]
function read<T,>(key:string,fallback:T):T{try{return JSON.parse(localStorage.getItem(key)||'null')??fallback}catch{return fallback}}
function SiteIcon({site,small=false}:{site:Site;small?:boolean}){const Icon=site.icon;return <span className={'site-icon '+(small?'small':'')} style={{color:site.color,background:site.color+'12'}}>{Icon?<Icon size={small?20:25} strokeWidth={1.8}/>:<span>{site.symbol}</span>}</span>}
function CategoryTabs({label,options,value,onChange,className=''}:{label:string;options:string[];value:string;onChange:(value:string)=>void;className?:string}){
 const root=useRef<HTMLDivElement>(null)
 const measure=useRef<HTMLDivElement>(null)
 const [expanded,setExpanded]=useState(false)
 const [visible,setVisible]=useState<string[]>(options)
 const [overflow,setOverflow]=useState(false)
 const optionKey=options.join('|')
 useEffect(()=>{
  const node=root.current, ruler=measure.current;if(!node||!ruler)return
  const update=()=>{
   const width=node.clientWidth
   const sizes=Array.from(ruler.querySelectorAll<HTMLElement>('[data-tab-size]')).map(item=>Math.ceil(item.getBoundingClientRect().width))
   const gap=5
   if(sizes.reduce((sum,w)=>sum+w,0)+Math.max(0,sizes.length-1)*gap<=width){setVisible(options);setOverflow(false);return}
   const moreWidth=Math.ceil(ruler.querySelector<HTMLElement>('[data-more-size]')!.getBoundingClientRect().width)+gap
   const budget=Math.max(0,width-moreWidth)
   const indices:number[]=[];let used=0
   for(let i=0;i<sizes.length;i++){const next=sizes[i]+(indices.length?gap:0);if(used+next>budget)break;indices.push(i);used+=next}
   const selected=options.indexOf(value)
   if(selected>=0&&!indices.includes(selected)){
    while(indices.length&&used+gap+sizes[selected]>budget){const removed=indices.pop()!;used-=sizes[removed]+(indices.length?gap:0)}
    indices.push(selected)
   }
   setVisible(indices.map(index=>options[index]));setOverflow(true)
  }
  const observer=new ResizeObserver(update);observer.observe(node);observer.observe(ruler);update()
  return()=>observer.disconnect()
 },[optionKey,value])
 useEffect(()=>setExpanded(false),[label])
 return <div ref={root} className={'category-pills group-tabs adaptive-tabs '+className} aria-label={label}>
  <div className="tabs-options">{(expanded?options:visible).map(name=><button key={name} aria-pressed={value===name} className={value===name?'selected':''} onClick={()=>onChange(name)}>{name}</button>)}</div>
  {overflow&&<button className="tabs-more" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?'收起':'更多'}{expanded?<ChevronUp size={13}/>:<ChevronDown size={13}/>}</button>}
  <div ref={measure} className="tabs-measure" aria-hidden="true">{options.map(name=><span data-tab-size key={name}>{name}</span>)}<span data-more-size className="measure-more">更多<ChevronDown size={13}/></span></div>
 </div>
}
function SiteGrid({columns,view,children}:{columns:string;view:'grid'|'list';children:React.ReactNode}){
 const ref=useRef<HTMLDivElement>(null)
 const [capacity,setCapacity]=useState(1)
 useEffect(()=>{
  const node=ref.current;if(!node)return
  const observer=new ResizeObserver(entries=>{
   const width=entries[0].contentRect.width
   setCapacity(Math.max(1,Math.floor((width+13)/(220+13))))
  })
  observer.observe(node);return()=>observer.disconnect()
 },[])
 const requested=columns==='auto'?4:Number(columns)
 const count=view==='list'?1:Math.min(requested,capacity)
 return <div ref={ref} className={'site-grid '+(view==='list'?'list-view':'')} style={{gridTemplateColumns:`repeat(${count}, minmax(0, 1fr))`}}>{children}</div>
}
function App(){
const [sites,setSites]=useState<Site[]>(()=>[...seed,...read<Site[]>('shiyepages-custom',[])])
const [favorites,setFavorites]=useState<string[]>(()=>read('shiyepages-favorites',['chatgpt','github','figma','notion']))
const [groupTabs,setGroupTabs]=useState<Record<string,string>>({});const [category,setCategoryState]=useState('全部网站');const [subcategory,setSubcategory]=useState('全部');function setCategory(value:string){setCategoryState(value);setSubcategory('全部')}const [query,setQuery]=useState('');const [engine,setEngine]=useState('站内');const [collapsed,setCollapsed]=useState(false)
const [dark,setDark]=useState(()=>read('shiyepages-dark',false));const [view,setView]=useState<'grid'|'list'>('grid');const [columns,setColumns]=useState(()=>read('shiyepages-columns','auto'))
const [addOpen,setAddOpen]=useState(false);const [settings,setSettings]=useState(false);const [toast,setToast]=useState('');const [formError,setFormError]=useState('');const [form,setForm]=useState({name:'',url:'',description:'',category:'开发工具',subcategory:'代码托管'});const input=useRef<HTMLInputElement>(null)
useEffect(()=>{document.documentElement.classList.toggle('dark',dark);localStorage.setItem('shiyepages-dark',JSON.stringify(dark))},[dark])
useEffect(()=>localStorage.setItem('shiyepages-favorites',JSON.stringify(favorites)),[favorites]);useEffect(()=>localStorage.setItem('shiyepages-columns',JSON.stringify(columns)),[columns])
useEffect(()=>{const fn=(e:KeyboardEvent)=>{if((e.ctrlKey||e.metaKey)&&e.key==='k'){e.preventDefault();input.current?.focus()}if(e.key==='Escape'){setQuery('')}};window.addEventListener('keydown',fn);return()=>window.removeEventListener('keydown',fn)},[])
useEffect(()=>{if(toast){const t=setTimeout(()=>setToast(''),2500);return()=>clearTimeout(t)}},[toast])
const toggleFavorite=(id:string)=>setFavorites(v=>v.includes(id)?v.filter(x=>x!==id):[...v,id])
const results=sites.filter(s=>(category==='全部网站'||(category==='我的收藏'?favorites.includes(s.id):s.category===category))&&(subcategory==='全部'||childCategory(s)===subcategory)&&(!query||engine!=='站内'||`${s.name} ${s.description} ${s.category} ${childCategory(s)}`.toLowerCase().includes(query.toLowerCase())))
const isParentCategory=(subcategories[category]?.length??0)>0
const availableChildren=isParentCategory?[...subcategories[category],...(sites.some(s=>s.category===category&&childCategory(s)==='其他')?['其他']:[])]:[]
const isHome=category==='全部网站'&&!query
const viewSwitch=<div className="view-toggle"><button aria-label="卡片视图" aria-pressed={view==='grid'} className={view==='grid'?'selected':''} onClick={()=>setView('grid')}><LayoutGrid size={16}/></button><button aria-label="列表视图" aria-pressed={view==='list'} className={view==='list'?'selected':''} onClick={()=>setView('list')}><List size={17}/></button></div>
const groups=query&&engine==='站内'?[{name:'搜索结果',items:results}]:category==='全部网站'?categories.slice(1).map(c=>({name:c.name,items:results.filter(s=>s.category===c.name)})):[{name:category,items:results}]

function submitSearch(e:React.FormEvent){e.preventDefault();if(!query.trim()){input.current?.focus();return}if(engine!=='站内'){const urls:Record<string,string>={Google:'https://www.google.com/search?q=',百度:'https://www.baidu.com/s?wd=',Bing:'https://www.bing.com/search?q='};window.open(urls[engine]+encodeURIComponent(query),'_blank','noopener,noreferrer')}}
function addSite(e:React.FormEvent){e.preventDefault();try{const url=new URL(form.url);if(!['https:','http:'].includes(url.protocol))throw new Error();const site:Site={...form,url:url.href,id:crypto.randomUUID(),color:'#5776cf',symbol:form.name.slice(0,1).toUpperCase()};const next=[...sites,site];setSites(next);localStorage.setItem('shiyepages-custom',JSON.stringify(next.filter(s=>!seed.some(p=>p.id===s.id))));setAddOpen(false);setForm({name:'',url:'',description:'',category:'开发工具',subcategory:'代码托管'});setFormError('');setCategory('全部网站');setQuery('');setToast('网站已添加')}catch{setFormError('请输入有效的 http:// 或 https:// 网址')}}
return <div className={'app '+(collapsed?'is-collapsed':'')}>
<aside className="sidebar"><div className="sidebar-brand-row"><a className="brand" href="#" onClick={e=>{e.preventDefault();setCategory('全部网站');setQuery('')}} aria-label="拾页首页"><span className="brand-mark"><Layers size={23}/></span><span className="brand-name">拾页<span>个人搜索工作台</span></span></a><Button className="sidebar-toggle" variant="ghost" size="icon" aria-label={collapsed?'展开侧栏':'折叠侧栏'} onClick={()=>setCollapsed(!collapsed)}>{collapsed?<PanelLeftOpen size={18}/>:<PanelLeftClose size={18}/>}</Button></div><div className="workspace-label">我的空间</div><nav aria-label="网站分类"><button className={'nav-item '+(category==='全部网站'?'active':'')} onClick={()=>{setCategory('全部网站');setQuery('')}} title="全部网站"><Compass size={19}/><span>全部网站</span><em>{sites.length}</em></button><button className={'nav-item '+(category==='我的收藏'?'active':'')} onClick={()=>{setCategory('我的收藏');setQuery('')}} title="我的收藏"><Star size={19}/><span>我的收藏</span><em>{favorites.length}</em></button><div className="nav-divider"/><div className="workspace-label">分类浏览</div>{categories.slice(1).map(c=><button key={c.name} title={c.name} className={'nav-item '+(category===c.name?'active':'')} onClick={()=>{setCategory(c.name);setQuery('')}}><c.icon size={19}/><span>{c.name}</span><em>{sites.filter(s=>s.category===c.name).length}</em></button>)}</nav><div className="sidebar-bottom"><div className="space-note"><Bookmark size={19}/><strong>把好网站，留在手边。</strong><p>少一点寻找，多一点专注。</p></div><button className="nav-item" onClick={()=>setDark(!dark)} title={dark?'切换浅色主题':'切换深色主题'}>{dark?<Sun size={19}/>:<Moon size={19}/>}<span>{dark?'浅色主题':'深色主题'}</span></button><button className="nav-item" onClick={()=>setSettings(true)} title="外观设置"><Settings2 size={19}/><span>外观设置</span></button><div className="profile"><span className="avatar">Y</span><div><strong>我的工作台</strong><span>只属于你的互联网</span></div><button aria-label="打开工作台设置" onClick={()=>setSettings(true)}><MoreHorizontal size={18}/></button></div></div></aside>
<div className="main-shell"><header className="mobile-topbar"><Button variant="ghost" size="icon" aria-label={collapsed?'关闭分类菜单':'打开分类菜单'} onClick={()=>setCollapsed(!collapsed)}>{collapsed?<X size={19}/>:<PanelLeftOpen size={19}/>}</Button><a href="#" onClick={e=>{e.preventDefault();setCategory('全部网站');setQuery('')}}><Layers size={19}/><span>拾页</span></a></header>
<main><section className={'search-hero compact-search '+(category==='全部网站'?'home-search':'category-search')} aria-label="搜索网站"><div className="search-engines">{['站内','Google','百度','Bing'].map(e=><button key={e} className={engine===e?'selected':''} onClick={()=>setEngine(e)}>{engine===e&&<span className="engine-dot"/>}{e}</button>)}</div><form className="search-box" onSubmit={submitSearch}><Search size={22}/><input ref={input} value={query} onChange={e=>setQuery(e.target.value)} placeholder={engine==='站内'?'搜索网站、工具或灵感…':`使用 ${engine} 搜索互联网…`} aria-label="搜索网站"/>{query?<button type="button" className="clear-search" aria-label="清除搜索" onClick={()=>setQuery('')}><X size={16}/></button>:<kbd><Command size={12}/> K</kbd>}<Button type="submit" className="search-submit">搜索</Button></form></section>
{!query&&category==='全部网站'&&<section className="favorites-section"><div className="section-heading"><h2><Star size={17}/> 我的常用</h2><button className="text-action" onClick={()=>setCategory('我的收藏')}>管理收藏 <ChevronRight size={14}/></button></div><div className="quick-links">{sites.filter(s=>favorites.includes(s.id)).slice(0,6).map(site=><a href={site.url} key={site.id} target="_blank" rel="noreferrer" className="quick-link"><SiteIcon site={site} small/><span>{site.name}</span><ArrowUpRight size={13}/></a>)}</div></section>}
<section className={'directory '+(isHome?'home-directory':'')}>
{!isHome&&<div className="directory-toolbar"><div className="directory-title"><h2>{query&&engine==='站内'?'搜索结果':category==='全部网站'?'发现好网站':category}</h2><span>{results.length} 个网站</span></div><div className="view-actions">{viewSwitch}</div></div>}
{isParentCategory&&<CategoryTabs label={category+'的二级分类'} options={['全部',...availableChildren]} value={subcategory} onChange={setSubcategory} className="category-page-tabs"/>}
{results.length===0?<div className="empty"><Search size={30}/><h3>{category==='我的收藏'?'还没有收藏的网站':'没有找到相关网站'}</h3><p>{category==='我的收藏'?'点击网站卡片上的星标，即可加入收藏。':'试试其他关键词，或添加一个新网站。'}</p><Button variant="outline" onClick={()=>{setQuery('');setCategory('全部网站')}}>查看全部网站</Button></div>:groups.filter(g=>g.items.length).map((group,index)=><section className="site-group" key={group.name}><div className="group-header-row"><div className="group-heading" hidden={isParentCategory}><span className="group-icon">{(()=>{const I=categories.find(c=>c.name===(isParentCategory?category:group.name))?.icon||Compass;return <I size={16}/>})()}</span><h3>{group.name}</h3><span>{group.items.length}</span><div/></div>{category==='全部网站'&&!query&&(subcategories[group.name]?.length??0)>0&&<CategoryTabs label={group.name+'的二级分类'} options={['全部',...subcategories[group.name]]} value={groupTabs[group.name]||'全部'} onChange={name=>setGroupTabs({...groupTabs,[group.name]:name})}/ >}{isHome&&index===0&&<div className="inline-view-switch">{viewSwitch}</div>}</div><SiteGrid columns={columns} view={view}>{group.items.filter(site=>category!=='全部网站'||Boolean(query)||!groupTabs[group.name]||groupTabs[group.name]==='全部'||childCategory(site)===groupTabs[group.name]).map(site=><article className="site-card" key={site.id}><a href={site.url} target="_blank" rel="noreferrer" className="site-main"><SiteIcon site={site}/><div className="site-info"><div className="site-name" title={site.name}><span>{site.name}</span><ArrowUpRight size={13}/></div><p title={site.description}>{site.description}</p></div></a><button className={'favorite-button '+(favorites.includes(site.id)?'is-favorite':'')} aria-label={(favorites.includes(site.id)?'取消收藏 ':'收藏 ')+site.name} title={favorites.includes(site.id)?'取消收藏':'加入收藏'} onClick={()=>toggleFavorite(site.id)}><Star size={15} fill={favorites.includes(site.id)?'currentColor':'none'}/></button></article>)}</SiteGrid>{category==='全部网站'&&!query&&groupTabs[group.name]&&groupTabs[group.name]!=='全部'&&!group.items.some(site=>childCategory(site)===groupTabs[group.name])&&<p className="group-empty">这个分类还没有网站，可以通过右上角添加。</p>}</section>)}
</section><footer><span><Layers size={14}/> 拾页 · 收好每一份灵感</span><span>保持好奇，慢慢探索。</span></footer></main></div>
<Dialog open={addOpen} onOpenChange={setAddOpen} title="添加一个好网站" description="把值得留下的网址，收进你的工作台。"><form className="site-form" onSubmit={addSite}><label>网站名称<input required maxLength={30} value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="例如：我的博客"/></label><label>网址<input required type="url" value={form.url} onChange={e=>setForm({...form,url:e.target.value})} placeholder="https://example.com"/></label><label>一句话介绍<input required maxLength={80} value={form.description} onChange={e=>setForm({...form,description:e.target.value})} placeholder="这个网站有什么特别之处？"/></label><label>一级分类<select value={form.category} onChange={e=>setForm({...form,category:e.target.value,subcategory:subcategories[e.target.value][0]||''})}>{categories.slice(1).map(c=><option key={c.name}>{c.name}</option>)}</select></label><label>二级分类<select value={form.subcategory} onChange={e=>setForm({...form,subcategory:e.target.value})}>{(subcategories[form.category].length?subcategories[form.category]:['未细分']).map(name=><option key={name} value={name==='未细分'?'':name}>{name}</option>)}</select></label>{formError&&<p role="alert" className="form-error">{formError}</p>}<div className="form-actions"><Button type="button" variant="outline" onClick={()=>setAddOpen(false)}>取消</Button><Button type="submit"><Plus size={16}/>添加网站</Button></div></form></Dialog>
<Dialog open={settings} onOpenChange={setSettings} title="让工作台更合你意" description="外观偏好会自动保存在当前浏览器。"><div className="settings-section"><h3>颜色主题</h3><div className="theme-options">{[{name:'浅色',dark:false,icon:Sun},{name:'深色',dark:true,icon:Moon}].map(t=><button key={t.name} className={dark===t.dark?'selected':''} onClick={()=>setDark(t.dark)}><t.icon size={20}/><span>{t.name}</span>{dark===t.dark&&<Check size={16}/>}</button>)}</div></div><div className="settings-section"><h3>每行网站数量</h3><div className="column-options">{['auto','2','3','4','5','6'].map(v=><button key={v} className={columns===v?'selected':''} onClick={()=>setColumns(v)}>{v==='auto'?'自适应':v+' 列'}</button>)}</div><p className="setting-note">所选列数为上限，内容区不足时自动减少，每张卡片至少约 220 px。</p></div><div className="preview-note"><FileText size={18}/><p>这是一版前端体验预览，收藏和新增网站仅保存在当前浏览器，尚未连接后端。</p></div><Button className="settings-done" onClick={()=>setSettings(false)}>完成</Button></Dialog>
{toast&&<div className="toast" role="status"><Check size={17}/>{toast}</div>}
</div>}
createRoot(document.getElementById('root')!).render(<React.StrictMode><App/></React.StrictMode>)
