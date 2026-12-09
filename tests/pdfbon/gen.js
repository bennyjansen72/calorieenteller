// Maakt de proef-PDF's: node tests/pdfbon/gen.js (vanuit tests/pdfbon)
const {chromium}=require('playwright');
(async()=>{
const b=await chromium.launch(),p=await b.newPage();
// digitale AH-achtige bon met kolommen (tekstlaag)
const rows=[['1','AH HALFVOLLE MELK','','1,19'],['2','AH BANANEN','0,49','0,98'],['','BONUS AHBANANEN','','-0,20'],['1','CALVE PINDAKAAS','','3,79'],['','BONUS CALVE PINDAKAAS','','1,14-'],['1','KOMKOMMER','','0,89']];
const html=`<html><body style="font-family:monospace;font-size:12px;width:300px;margin:20px">
<div style="text-align:center">Albert Heijn<br>Filiaal 1234 Dorpsstraat 1</div><br>
<table style="width:100%;font-family:monospace;font-size:12px"><tr><td>AANTAL</td><td>OMSCHRIJVING</td><td>PRIJS</td><td>BEDRAG</td></tr>
${rows.map(r=>`<tr>${r.map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')}
<tr><td></td><td>SUBTOTAAL</td><td></td><td>6,85</td></tr><tr><td></td><td>TOTAAL</td><td></td><td>5,51</td></tr><tr><td></td><td>PINNEN</td><td></td><td>5,51</td></tr></table>
<p>BTW 9% 0,55<br>05-12-2026 14:33 KASSA 3</p></body></html>`;
await p.setContent(html); await p.pdf({path:'ah.pdf',width:'90mm',height:'200mm'});
// ingescande bon: alleen een plaatje
await p.setViewportSize({width:340,height:520}); const png=await p.screenshot({fullPage:true});
await p.setContent(`<html><body style="margin:0"><img src="data:image/png;base64,${png.toString('base64')}" style="width:90mm"></body></html>`);
await p.pdf({path:'scan.pdf',width:'90mm',height:'150mm'});
await b.close()})();
