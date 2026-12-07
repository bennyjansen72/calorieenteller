# synthetische kassabonnen: tekst (42 kolommen) + verwachte uitkomst
def row(l,r='',w=42): return l+' '*max(1,w-len(l)-len(r))+r
def ah():
    L=['','        Albert Heijn','     Dorpsstraat 12, Utrecht','       Tel. 030-1234567','',
       row('AANTAL OMSCHRIJVING','PRIJS  BEDRAG'),row('       BONUSKAART','xx1234'),
       row('1      AH HALFVOLLE MELK','1,19'),row('2      AH BANANEN','0,49   0,98'),
       row('1      CALVE PINDAKAAS','3,79'),row('1      KOMKOMMER','0,89'),
       row('1      AH KIPFILET 500G','6,49'),row('3      COCA COLA 1,5L','2,29   6,87'),
       row('1      STATIEGELD','0,45'),row('1      AH VOLKORENBROOD','2,15'),
       row('0,412KG BOSPEEN','2,49'),
       row('12     SUBTOTAAL','25,30'),'',
       row('       BONUS AH BANANEN','-0,20'),row('       BONUS CALVE PINDAKAAS','-1,14'),
       row('       BONUS COCA COLA','-2,29'),'',
       row('       UW VOORDEEL','3,63'),row('       waarvan',''),row('       BONUS BOX','0,00'),'',
       row('       TOTAAL','21,67'),'',row('       PINNEN','21,67'),'',
       row('BTW      OVER      EUR'),row('9%       19,84     1,79'),'',
       '05-12-2026 14:33   2345   12   345','     Vragen over je boodschappen?','       Bedankt en tot ziens']
    exp=dict(s='Albert Heijn',tot=21.67,d='2026-12-05',l=[(1,1.19,0),(2,.98,.2),(1,3.79,1.14),(1,.89,0),(1,6.49,0),(3,6.87,2.29),(1,.45,0),(1,2.15,0),(.412,2.49,0)])
    return L,exp
def jumbo():
    L=['','           JUMBO','    Jumbo Utrecht Centrum','     www.jumbo.com','',
       row('Jumbo Halfvolle Melk 1L','1,15'),row('Hak Bruine Bonen','1,39'),
       row('2 x 0,89',''),row('Jumbo Yoghurt Vol','1,78'),
       row('Kipfilet 1kg','9,99'),row('  Korting Kipfilet','-2,00'),
       row('Jumbo Appels Elstar','1,99'),row('Lays Paprika','2,19'),
       row('Statiegeld','0,15'),row('Statiegeldbon','-0,75'),'',
       row('Totaal','15,89'),row('Pin','15,89'),'',
       row('Aantal artikelen: 9',''),'Datum: 03/12/26 18:02','  Bedankt voor uw bezoek']
    exp=dict(s='Jumbo',tot=15.89,d='2026-12-03',l=[(1,1.15,0),(1,1.39,0),(2,1.78,0),(1,9.99,2),(1,1.99,0),(1,2.19,0),(1,.15,0),(1,-.75,0)])
    return L,exp
def lidl():
    L=['','             LIDL','   Lidl Nederland GmbH','     Amsterdamseweg 5','',row('','EUR'),
       row('Volle melk','1,09 A'),row('Bananen',''),row('  0,555 kg x 1,99 EUR/kg','1,10 A'),
       row('Volkoren brood','1,49 A'),row('Roomboter croissant',''),row('  4 x 0,39','1,56 A'),
       row('Pindakaas','1,79 A'),row('Lidl Plus korting','-0,30'),
       row('Wc-papier 8 rol','3,49 B'),'',row('Te betalen','10,22'),row('Pinnen','10,22'),'',
       row('BTW%   Netto   BTW   Bruto'),row('A 9%   6,34   0,57   6,91'),'',
       '28.11.2026  17:45  Kassa 2']
    exp=dict(s='Lidl',tot=10.22,d='2026-11-28',l=[(1,1.09,0),(.555,1.10,0),(1,1.49,0),(4,1.56,0),(1,1.79,.3),(1,3.49,0)])
    return L,exp
def plus():
    L=['','            PLUS','     PLUS Jansen Zeist','','',
       row('PLUS Magere yoghurt','1,29'),row('Unox rookworst','3,49'),row('  Actie 2e halve prijs','-1,75'),
       row('Unox rookworst','3,49'),row('Brinta','2,89'),row('Tomaten tros','2,29'),
       row('Heineken 6x33cl','6,99'),row('Statiegeld','0,90'),'',
       row('Totaal','19,59'),row('Betaald PIN','19,59'),'','Datum 01-12-2026 10:12','  Bedankt en graag tot ziens']
    exp=dict(s='Plus',tot=19.59,d='2026-12-01',l=[(1,1.29,0),(1,3.49,1.75),(1,3.49,0),(1,2.89,0),(1,2.29,0),(1,6.99,0),(1,.90,0)])
    return L,exp
ALL={'ah':ah,'jumbo':jumbo,'lidl':lidl,'plus':plus}
def ah_long():
    import random; rnd=random.Random(7)
    names=['AH HALFVOLLE MELK','AH BANANEN','CALVE PINDAKAAS','KOMKOMMER','AH KIPFILET','AH VOLKORENBROOD','HAK BRUINE BONEN','AH JONGE KAAS 48+','UNOX ROOKWORST','AH EIEREN 10ST','DOUWE EGBERTS AROMA','AH PAPRIKA MIX','LAY\'S NATUREL','AH YOGHURT GRIEKS','HEINZ TOMATO KETCHUP','AH SPAGHETTI','BERTOLLI OLIJFOLIE','AH ROERBAKGROENTE','CHIQUITA ANANAS','AH APPELSAP','DR OETKER PIZZA','AH WC-PAPIER','DREFT AFWASMIDDEL','AH TOMATEN','CONIMEX BOEMBOE','AH AARDAPPELEN']
    L=['','        Albert Heijn','     Stationsplein 3, Zeist','',row('AANTAL OMSCHRIJVING','PRIJS  BEDRAG'),row('       BONUSKAART','xx1234')]
    items=[];cnt=0
    for n in names:
        q=rnd.choice([1,1,1,2,3]);u=round(rnd.uniform(0.59,7.99),2);t=round(q*u,2);cnt+=q
        f=lambda v:('%.2f'%v).replace('.',',')
        L.append(row(('%-7d'%q)+n,(f(u)+'   '+f(t)) if q>1 else f(t)));items.append([q,t,0])
    sub=round(sum(i[1] for i in items),2); f=lambda v:('%.2f'%v).replace('.',',')
    L+= [row('%-7dSUBTOTAAL'%cnt,f(sub)),'']
    disc=[(1,0.50),(4,1.25),(9,2.10)]
    for i,d in disc: L.append(row('       BONUS '+names[i],'-'+f(d))); items[i][2]=d
    tot=round(sub-sum(d for _,d in disc),2)
    L+=['',row('       UW VOORDEEL',f(sum(d for _,d in disc))),'',row('       TOTAAL',f(tot)),'',row('       PINNEN',f(tot)),'','02-12-2026 19:05   2345   12   345','       Bedankt en tot ziens']
    return L,dict(s='Albert Heijn',tot=tot,d='2026-12-02',l=[tuple(i) for i in items])
ALL['ahlong']=ah_long
