"""Makes the boxes of this example: the game's (boxes.json says which part is which box) out of the parts here, engine.js and cards.txt, and the picture boxes out of Arcmage's artwork.
box1, box3 and box4 (the score table and the tool bars) are their own source.
  git clone --depth 1 https://github.com/fantasy-fire-siege/vanilla-card-set <there>; python3 make.py <there>
arcmage.json has the cards that are used: name, artist, where the artwork is from, and the id its picture goes by. cards.txt has what they cost and do here."""
import json,re,io,os,base64,collections,sys
os.chdir(os.path.dirname(os.path.abspath(__file__)))
from PIL import Image
ART=sys.argv[1]; K=json.load(open('arcmage.json'))
LANDS={'W':['E5','E4','E3','E7','E11'],'U':['N4','N14','N7','N13','N11'],'B':['D1','D10','D4','D5','D14'],'R':['R1','R2','R15','R8','R9'],'G':['G3','G4','G6','G7','G10']}
TOK={'Falcon':'G32','Militia':'E49','Knight':'E38','Merfolk':'N32','Skeleton':'D18','Hydra':'D33','Orc':'R44','Warg':'R69','Sapling':'G47','Elf':'G21'}
TINT={'E':'#d8c994','N':'#9fc3dc','D':'#8f83a3','R':'#dd9f86','G':'#a3c79a','X':'#b3bcbc'}
name=lambda k:K[k]['name'].replace(' Token','')
text=collections.OrderedDict(); lead={}; used=[]; cur=None
for l in open('cards.txt').read().strip().split('\n'):
    if l[0]=='@':
        cur=l[1]; text[cur]=[]
        if len(l)>2: k,r=l[3:].split('|',1); lead[cur]=name(k)+'|'+r; used.append(k)
        continue
    k,r=l.split('|',1); text[cur].append(name(k)+'|'+r); used.append(k)
d=[k for k,n in collections.Counter(used).items() if n>1]; assert not d,d
n=[name(k) for k in used]+[name(k) for l in LANDS.values() for k in l]; d=[k for k,c in collections.Counter(n).items() if c>1]; assert not d,d
assert all('|' not in x for x in n)
for c in text: print(c,len(text[c]))
allk=list(dict.fromkeys(used+[k for l in LANDS.values() for k in l]+list(TOK.values())))
src=lambda x:{'wtactics.org':'WTactics','wtacticts.org':'WTactics'}.get(x,x)
pic={name(k):k for k in used+[k for l in LANDS.values() for k in l]}; by={k:K[k]['artist']+'|'+src(K[k]['artworkLicensor']) for k in allk}
people=sorted(set(by.values())); idx={p:i for i,p in enumerate(people)}
js='const LEAD = '+json.dumps(lead,ensure_ascii=False)+';\nconst TEXT = '+json.dumps({c:'\n'.join(v) for c,v in text.items()},ensure_ascii=False)+';\nconst LAND = '+json.dumps({c:[name(k) for k in v] for c,v in LANDS.items()},ensure_ascii=False)+';\nconst PIC = '+json.dumps(pic,ensure_ascii=False)+', TOKPIC = '+json.dumps(TOK)+', PEOPLE = '+json.dumps(people,ensure_ascii=False)+', BY = '+json.dumps({k:idx[v] for k,v in by.items()})+';\n'
I=json.load(open('boxes.json')); ids=I['ids']
for part,box in ids.items():
    h=re.sub(r'/\*([a-z]+\.(?:css|js))\*/',lambda m:open(m[1]).read().rstrip(),open({'theirs':'table','mine':'table'}.get(part,part)+'.html').read())
    if part=='rules': h=h.replace('/*ENGINE*/',open('engine.js').read().replace('/*DATA*/',js).rstrip()).replace('/*PARTS*/',json.dumps({a:b for a,b in ids.items() if a not in('rules','dark')})).replace('/*STATES*/',json.dumps(I['states'])).replace('%group%',I['group'])
    open(f'../{box}.html','w').write(h.replace('%rules%',ids['rules']).replace('%playersH%',str(I['playersH'])))
q=66; P={}
for k in allk:
    im=Image.open(os.path.join(ART,'art',K[k]['id']+'.webp')).convert('RGBA'); bb=im.getchannel('A').point(lambda a:255 if a>16 else 0).getbbox(); im=im.crop(bb) if bb else im
    # on the card's own colour, in a window 4 wide and 3 high: a tall picture keeps its top, a wide one its middle
    W,H=(320,240); r=max(W/im.width,H/im.height) if im.width/im.height<1.5 and im.height/im.width<1.5 or k in sum(LANDS.values(),[]) else max(min(W/im.width,H/im.height)*1.02,min(W/im.width,(H*1.25)/im.height)); r=min(W/im.width,H/im.height)*.97 if k in ('D64','R80','D87','X6') else r; im=im.resize((max(1,round(im.width*r)),max(1,round(im.height*r))),Image.LANCZOS)
    c=tuple(int(TINT[k[0]][i:i+2],16) for i in (1,3,5)); o=Image.new('RGB',(W,H),c); g=Image.radial_gradient('L').resize((int(W*1.5),int(H*1.6))).crop((int(W*.25),int(H*.2),int(W*1.25),int(H*1.2))); o=Image.composite(o,Image.new('RGB',(W,H),tuple((x+255*2)//3 for x in c)),g.point(lambda v:min(255,int(v*1.1))))
    o.paste(im,((W-im.width)//2,0 if im.height>=H else H-im.height),im); b=io.BytesIO(); o.save(b,'WEBP',quality=q,method=6); P[k]=base64.b64encode(b.getvalue()).decode()
tot=sum(map(len,P.values())); parts=-(-tot//960000); print('pictures',len(P),'chars',tot,'boxes',parts)
ks=list(P); out=[[] for _ in range(parts)]; size=[0]*parts
for k in sorted(ks,key=lambda k:-len(P[k])): i=size.index(min(size)); out[i].append(k); size[i]+=len(P[k])
for i,l in enumerate(out):
    h='<!doctype html><!-- Pictures for the cards. From Arcmage (arcmage.org), by the artists named on the cards, cropped and made smaller. CC BY-SA 4.0: https://creativecommons.org/licenses/by-sa/4.0/ (David Revoy: CC BY 4.0). See CREDITS.md -->\n<script>\nconst P = '+json.dumps({k:P[k] for k in l},separators=(',',':'))+';\n/* the game asks for them once it has started; they go in small parcels */\nexp7.on(\'want\', (v, from) => { const k = Object.keys(P); for (let i = 0; i < k.length; i += 12) exp7.send(from, \'pics\', Object.fromEntries(k.slice(i, i + 12).map(x => [x, P[x]]))); exp7.send(from, \'all\', '+str(i+1)+'); });\n</script>\n'
    open(f'../pics{i+1}.html','w').write(h); print(i+1,len(l),len(h))
T=open('../CREDITS.md','w'); T.write("""# Credits

The card names and the artwork in this example are from [Arcmage](https://arcmage.org), the free card game of the wtactics.org project, taken from the
[Vanilla card set](https://github.com/fantasy-fire-siege/vanilla-card-set) of fantasy-fire-siege. They are licensed [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/);
David Revoy's pictures are [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), and those marked CC0 or from old books are in the public domain.

**Changed here:** the pictures were cropped, made smaller and put on a plain background. The changed pictures (`pics*.html`) are shared under CC BY-SA 4.0.
What the cards cost and do is this example's own. Neither Arcmage nor any of the artists has anything to do with Exp7 or endorses it. None of this is Wizards of the Coast's or Magic: The Gathering's content.

| Card | Picture by | From |
|---|---|---|
"""); [T.write(f"| {name(k)} | {K[k]['artist']} | {src(K[k]['artworkLicensor'])} |\n") for k in sorted(allk,key=name)]; T.close()
