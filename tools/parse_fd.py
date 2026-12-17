import json,re,sys
raw=json.load(open(sys.argv[1]))
JP={'ryu':'リュウ','luke':'ルーク','jamie':'ジェイミー','chunli':'春麗','guile':'ガイル','kimberly':'キンバリー','juri':'ジュリ','ken':'ケン','blanka':'ブランカ','dhalsim':'ダルシム','ehonda':'エドモンド本田','deejay':'ディージェイ','manon':'マノン','marisa':'マリーザ','jp':'JP','zangief':'ザンギエフ','lily':'リリー','cammy':'キャミィ','rashid':'ラシード','aki':'A.K.I.','ed':'エド','gouki_akuma':'豪鬼','vega_mbison':'ベガ','terry':'テリー','mai':'舞','elena':'エレナ','sagat':'サガット','cviper':'C.ヴァイパー','alex':'アレックス','ingrid':'イングリッド','yasmine':'ヤスミン','arjun':'アルジュン'}
def num(s):
    m=re.search(r'\d+',s.replace(',',''));return int(m.group()) if m else 0
def pct(s,key):
    m=re.search(key+r'\s*(\d+)\s*[%％]',s);return int(m.group(1)) if m else 0
out={}
for cid,v in raw['chars'].items():
    mv=[]
    for i,r in enumerate(v['rows']):
        sec,name,start,act,rec,hit,blk,canc,dmg,scal=r[:10];note=r[-1]
        nm=re.sub(r'\s*(弱|中|強)(ホールド)?(\s*(弱|中|強)(ホールド)?)*$','',name).strip()
        bt=re.search(r'((?:\s*(?:弱|中|強)(?:ホールド)?)+)$',name)
        m={'i':i,'n':nm,'btn':re.sub(r'\s','',bt.group(1)) if bt else '','sec':sec,'d':num(dmg),'dr':dmg,'cx':canc,'su':start,'act':act,'rec':rec,'oh':hit}
        if '始動補正' in scal: m['st']=pct(scal,'始動補正')
        if 'コンボ補正' in scal: m['c']=pct(scal,'コンボ補正')
        if '即時補正' in scal: m['imm']=pct(scal,'即時補正');m['immSp']=1 if '必殺技キャンセル時のみ' in note or 'キャンセル時のみ' in note else 0
        if '乗算補正' in scal: m['mul']=pct(scal,'乗算補正')
        if scal and not any(k in scal for k in ['始動補正','コンボ補正','即時補正','乗算補正']): m['sx']=scal
        if re.match(r'^(\[.*?\]|【.*?】)?\s*OD',nm): m['od']=1
        mm=re.match(r'^(\[.*?\])?\s*(SA[123]|CA)',nm)
        if sec=='スーパーアーツ' and mm: m['sa']=mm.group(2).replace('SA','') if mm.group(2)!='CA' else 'ca'
        if sec=='必殺技': m['sp']=1
        if sec=='通常投げ' or '投' in r[-2]: m['th']=1
        if note: m['note']=note[:160]
        mv.append(m)
    out[cid]={'name':JP.get(cid,cid),'hp':int(v['hp'] or 10000),'moves':mv}
json.dump({'version':raw['version'],'source':raw['source'],'chars':out},open(sys.argv[2],'w'),ensure_ascii=False,separators=(',',':'))
