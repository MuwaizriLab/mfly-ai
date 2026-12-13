import { parseCard } from './scrape.mjs';
const cases = [
 ['15:14','15:10','Dubai, Dubai International Airport','KAC673','Kuwait Airways','T4','Gate','76','Departed',''],
 ['15:25','Riyadh, King Khalid International Airport','KNE232','Flynas','T1','Gate','T4','Cancelled'],
 ['16:00','Dubai, Dubai International Airport','JZR125','Jazeera Airways','T5','Gate','134'],
 ['15:43','Dubai','UAE857','15:43','Arrived'],
 ['11:21','11:10','دمشق، مطار دمشق الدولي','KAC551','الخطوط الجوية الكويتية','T4','65','أقلعت'],
 ['14:10','Marka, Marka International Airport','JZR252','Jazeera Airways','T5','T5','CANCELLED'],
 ['15:00','Doha','QTR1077','Qatar Airways','T4','73A'],
 ['16:20','القاهرة، مطار القاهرة الدولي','JZR732','طيران الجزيرة','T5','السير','3','متأخرة'],
];
for (const c of cases) console.log(JSON.stringify(parseCard(c)));
