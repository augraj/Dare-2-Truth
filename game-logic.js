'use strict';
// Dare to Truth shared game logic: question bank, reply validation,
// points and winner outcomes. Extracted from Demo v1.3 preview-main.html
// (same code Augustine tested) and used server-side so knockouts and
// points are decided by the server, never by a player's phone.
/* ================= LOGIC START (pure, tested by test.mjs) ================= */
const VALS = {
  colour:"red|blue|green|yellow|pink|purple|orange|black|white|brown|grey|gray|golden|silver|violet|maroon|turquoise",
  food:"biryani|rice|pizza|burger|pasta|noodles|dosa|idli|chapati|roti|curry|chicken|fish|mutton|beef|pork|salad|soup|sandwich|pancake|omelette|sushi|tacos|kebab|shawarma|paratha|upma|pongal|sambar|rasam",
  fruit:"mango|apple|banana|orange|grapes|papaya|pineapple|watermelon|strawberry|kiwi|pear|peach|plum|guava|pomegranate|fig|dates|lemon|cherry|melon",
  animal:"dog|cat|elephant|lion|tiger|horse|cow|goat|rabbit|monkey|bear|panda|penguin|dolphin|parrot|peacock|deer|fox|wolf|giraffe|zebra|kangaroo|turtle|butterfly",
  place:"dubai|india|kerala|chennai|mumbai|delhi|bangalore|hyderabad|goa|abu dhabi|sharjah|qatar|oman|kuwait|bahrain|saudi|london|paris|singapore|malaysia|thailand|america|canada|australia|germany|france|italy|spain|japan|china|nepal|sri lanka|pakistan|bangladesh|philippines|egypt|kenya|switzerland|maldives|bali|new york|toronto|sydney",
  month:"january|february|march|april|may|june|july|august|september|october|november|december",
  number:"zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|\\d+",
  yesno:"yes|yeah|yep|no|nope|never|always|sometimes|often|rarely",
  sport:"cricket|football|soccer|tennis|badminton|basketball|volleyball|hockey|swimming|running|chess|carrom|kabaddi|golf|boxing|table tennis",
  season:"summer|winter|spring|autumn|monsoon|rainy season",
  drink:"tea|coffee|juice|milk|water|lemonade|buttermilk|lassi|soda|hot chocolate|filter coffee|masala tea|green tea",
  job:"teacher|doctor|engineer|nurse|driver|manager|accountant|designer|developer|salesman|saleswoman|clerk|officer|technician|supervisor|consultant|analyst|executive|assistant|chef|electrician|plumber|pharmacist|lawyer|banker|receptionist|operator|coordinator|administrator|principal|professor|scientist|architect|journalist|photographer|tailor|farmer|policeman|policewoman|soldier|pilot|captain"
};
/* Each question: [question, answerValues, answerFrameWords, sampleDirectAnswer]
   A reply is "answering" only when an answer value appears WITH a frame word
   (or the sentence starts "<value> is/are"), so merely mentioning a common
   word in an unrelated sentence stays safe. */
const QUESTIONS = {
family:[
["What is your favourite colour?","@colour","favourite|favorite|colour|color|like|love|prefer|best|choice|choose","My favourite colour is blue."],
["What is your favourite food?","@food","favourite|favorite|food|dish|like|love|prefer|best|eat|choice","My favourite food is biryani."],
["How old are you?","@number","years old|year old|age|i am|im|turning|turned","I am twenty five years old."],
["Where were you born?","@place","born|birthplace|hometown|native","I was born in Kerala."],
["Which city do you live in?","@place","live|lives|living|stay|staying|reside|based in|home is in","I live in Dubai city."],
["What is your favourite movie?","movie|film|cinema","favourite|favorite|like|love|best|watch","My favourite movie is a comedy film."],
["Do you have a pet at home?","@animal|@yesno","pet|have a|keep a|own a","Yes, I have a pet dog."],
["How many brothers and sisters do you have?","@number","brother|brothers|sister|sisters|sibling|siblings","I have two brothers and one sister."],
["What is your favourite fruit?","@fruit","favourite|favorite|fruit|like|love|prefer|best|eat","My favourite fruit is mango."],
["Are you a morning person or a night person?","morning person|night person|early bird|night owl","i am a|i am an|prefer|like","I am a morning person always."],
["Do you prefer tea or coffee?","@drink","prefer|like|love|drink|choose|choice","I prefer coffee in the morning."],
["What is your favourite season?","@season","favourite|favorite|season|like|love|prefer|best","My favourite season is winter time."],
["What is your best friend's name?","best friend","name is|called|is my|my best","My best friend name is Arun."],
["What is your favourite game to play?","housie|ludo|chess|carrom|cricket|football|badminton|cards|antakshari","favourite|favorite|game|like|love|play|best","My favourite game is housie night."],
["What is your lucky number?","@number","lucky|number is|is my","My lucky number is seven today."],
["Which dish do you cook the best?","@food","cook|best|make|prepare|speciality|specialty","I cook chicken curry the best."],
["What is your mother tongue?","tamil|hindi|malayalam|telugu|kannada|english|urdu|arabic|marathi|bengali|punjabi|gujarati","mother tongue|language is|speak at home|native language","My mother tongue is Tamil language."],
["What is your favourite sweet?","laddu|jalebi|gulab jamun|payasam|halwa|cake|chocolate|ice cream|kheer|mysore pak|barfi|rasgulla","favourite|favorite|sweet|like|love|prefer|best","My favourite sweet is gulab jamun."],
["What do you usually do on weekends?","shopping|sleeping|resting|cleaning|cooking|travelling|traveling|movies|visiting|fishing|gardening","weekend|weekends|usually|saturday|sunday","On weekends I usually go shopping."],
["What is your favourite flower?","rose|jasmine|lily|lotus|sunflower|marigold|tulip|orchid|hibiscus|daisy","favourite|favorite|flower|like|love|prefer|best","My favourite flower is jasmine always."],
["In which month is your birthday?","@month","birthday|born in|birth month","My birthday is in January month."],
["What is your dream holiday destination?","@place","dream|holiday|destination|visit|travel to|want to go","My dream holiday destination is Switzerland."],
["What is your favourite festival?","diwali|christmas|eid|pongal|onam|holi|new year|ramadan|navratri|rakhi","favourite|favorite|festival|like|love|celebrate|best","My favourite festival is Christmas day."],
["Do you like spicy food?","@yesno|spicy","like|love|hate|prefer|eat","Yes, I like spicy food very much."],
["What is your favourite song?","song|music|melody","favourite|favorite|like|love|best|listen","My favourite song is an old melody."],
["What is your hobby?","gardening|cooking|reading|singing|dancing|painting|fishing|photography|knitting|drawing|writing|cycling|swimming","hobby|like|love|enjoy|free time","My hobby is gardening every evening."],
["Which sport do you enjoy watching?","@sport","watch|watching|enjoy|like|love|favourite|favorite","I enjoy watching cricket matches always."],
["What time do you usually wake up?","@number","wake|wake up|get up|morning at|o clock","I usually wake up at six."],
["What is your favourite vegetable?","potato|tomato|onion|carrot|beans|cauliflower|cabbage|brinjal|okra|pumpkin|spinach|peas|corn|cucumber","favourite|favorite|vegetable|like|love|prefer|best","My favourite vegetable is potato always."],
["Who is your favourite actor?","actor|actress|hero|heroine","favourite|favorite|like|love|best|fan of","My favourite actor is a great hero."],
["What are you most afraid of?","darkness|snakes|spiders|heights|dogs|ghosts|thunder|insects|cockroaches|lizards|deep water","afraid|fear|scared|frightened","I am most afraid of snakes."],
["What is your hidden talent?","singing|dancing|drawing|mimicry|cooking|whistling|juggling|storytelling|acting|painting","talent|good at|can do|hidden","My hidden talent is singing songs."]
],
corporate:[
["What is your job role?","@job","i am a|i am an|work as|my job|my role|working as","I work as a sales manager."],
["How many years of experience do you have?","@number","years of experience|year of experience|experience|working for","I have ten years of experience."],
["Do you prefer working from home or office?","work from home|working from home|from home|office","prefer|like|love|choose","I prefer working from home always."],
["What is your favourite office snack?","biscuits|cookies|nuts|chips|fruit|chocolate|sandwich|samosa|popcorn|crackers","favourite|favorite|snack|like|love|prefer|best","My favourite office snack is biscuits."],
["How do you travel to office?","car|bus|metro|train|taxi|walking|cycle|bike|carpool","travel|commute|come by|go by|reach office","I travel to office by metro."],
["How many cups of coffee do you drink daily?","@number","cups|cup of|coffee|daily|every day","I drink three cups of coffee daily."],
["What is your favourite weekday?","monday|tuesday|wednesday|thursday|friday|saturday|sunday","favourite|favorite|weekday|like|love|best","My favourite weekday is Friday always."],
["What is your dream job?","@job","dream|want to be|wish to be|become a|become an","My dream job is a pilot."],
["Which skill do you want to learn?","excel|presentation|leadership|communication|coding|design|marketing|negotiation|public speaking|data analysis|project management","learn|skill|want to|improve","I want to learn public speaking."],
["What is your favourite team outing place?","@place|beach|park|resort|restaurant|mall|desert safari","team outing|outing|favourite|favorite|like|best","My favourite team outing place is the beach."],
["Do you listen to music while working?","@yesno|music","listen|while working|at work","Yes, I listen to music while working."],
["What is your favourite meeting time?","@number|morning|afternoon|evening","meeting|meetings|prefer|like|best","My favourite meeting time is morning."],
["Which month do you take your annual leave?","@month","leave|annual leave|vacation|holiday","I take my annual leave in December."],
["What is your career goal?","manager|director|leader|promotion|business|expert|head of|senior","goal|aim|want to become|dream","My career goal is becoming a director."],
["Which language do you use most at work?","english|hindi|tamil|malayalam|arabic|urdu|telugu","at work|use most|speak most|language","I use English most at work."],
["What is on your office desk right now?","plant|photo|calendar|notebook|laptop|mug|pen holder|clock|headphones","desk|on my desk","A small plant is on my desk."],
["Who is your role model at work?","manager|boss|mentor|leader|director|senior","role model|mentor|inspire|admire","My manager is my role model at work."],
["What is your favourite training topic?","leadership|communication|excel|safety|sales|customer service|teamwork|time management","training|favourite|favorite|like|best","My favourite training topic is leadership."],
["Do you like attending long meetings?","@yesno|meetings","like|love|hate|enjoy|prefer","No, I do not like long meetings."],
["What is your favourite lunch during workdays?","@food","lunch|favourite|favorite|like|eat|prefer","My favourite lunch is chicken biryani."],
["How many emails do you get every day?","@number","emails|email|every day|daily|inbox","I get fifty emails every day."],
["What is your favourite office tool or app?","excel|teams|outlook|whatsapp|zoom|powerpoint|word|slack|google drive","favourite|favorite|app|tool|use|like","My favourite office app is Teams."],
["Which quality do you value in a colleague?","honesty|teamwork|punctuality|kindness|hard work|support|patience|creativity","value|quality|colleague|important","I value honesty in a colleague most."],
["What do you do during your lunch break?","walking|resting|chatting|reading|shopping|napping|praying|calling family","lunch break|during lunch|break time","During lunch break I go walking."],
["What is your favourite presentation style?","slides|storytelling|charts|videos|demo|whiteboard","presentation|present|favourite|favorite|like","My favourite presentation style is storytelling."],
["How early do you reach office?","@number","early|reach office|arrive|before time","I reach office thirty minutes early."],
["What is your favourite stationery item?","pen|notebook|sticky notes|highlighter|marker|stapler|scissors|tape","stationery|favourite|favorite|like|best","My favourite stationery item is a pen."],
["Which department do you work in?","sales|marketing|finance|operations|human resources|accounts|logistics|production|quality|administration|customer service","department|work in|team is","I work in the sales department."],
["What motivates you at work?","salary|appreciation|team|growth|learning|recognition|bonus|challenge","motivate|motivates|motivation|inspire","Appreciation motivates me at work daily."],
["Do you prefer morning shifts or evening shifts?","morning shift|morning shifts|evening shift|evening shifts|night shift","prefer|like|choose","I prefer morning shifts at work."],
["What is your favourite team-building game?","housie|ludo|quiz|antakshari|chor police|snakes and ladders|form words","team building|team-building|favourite|favorite|game|like","My favourite team-building game is housie."],
["How long is your daily commute?","@number","commute|minutes|hour|hours|travel time","My daily commute is forty minutes."]
],
kids:[
["What is your favourite cartoon?","cartoon|tom and jerry|doraemon|shinchan|mickey mouse|peppa pig|paw patrol|spongebob","favourite|favorite|like|love|watch|best","My favourite cartoon is Tom and Jerry."],
["What is your favourite animal?","@animal","favourite|favorite|animal|like|love|prefer|best","My favourite animal is a panda."],
["What is your favourite ice cream flavour?","vanilla|chocolate|strawberry|mango|butterscotch|pistachio|cookies and cream","ice cream|flavour|flavor|favourite|favorite|like|love","My favourite ice cream flavour is chocolate."],
["What is your favourite colour?","@colour","favourite|favorite|colour|color|like|love|prefer|best","My favourite colour is pink today."],
["What is your favourite school subject?","maths|math|science|english|art|music|computer|sports|drawing|hindi|tamil|social science","subject|favourite|favorite|like|love|best","My favourite school subject is maths."],
["Who is your best friend?","best friend","name is|called|is my|my best","My best friend name is Sara."],
["What is your favourite toy?","teddy bear|car|doll|ball|blocks|train|kite|yo-yo|puzzle|robot|bicycle","toy|favourite|favorite|like|love|play","My favourite toy is a teddy bear."],
["What is your favourite fruit?","@fruit","favourite|favorite|fruit|like|love|prefer|best","My favourite fruit is banana always."],
["Who is your favourite superhero?","spiderman|spider man|batman|superman|iron man|hulk|thor|captain america|wonder woman|shaktiman","superhero|favourite|favorite|like|love|best","My favourite superhero is Spiderman always."],
["What is your favourite game?","hide and seek|cricket|football|ludo|housie|tag|skipping|carrom|chess|video game","game|favourite|favorite|like|love|play","My favourite game is hide and seek."],
["Do you have a pet?","@animal|@yesno","pet|have a|keep a","Yes, I have a pet cat."],
["What is your favourite story?","story|fairy tale|panchatantra|akbar birbal|tenali raman|cinderella|snow white","favourite|favorite|like|love|best|read","My favourite story is Cinderella always."],
["What is your favourite snack?","chips|biscuits|cookies|popcorn|chocolate|cake|noodles|samosa|french fries","snack|favourite|favorite|like|love|eat","My favourite snack is popcorn always."],
["What is your favourite juice?","orange juice|mango juice|apple juice|lemon juice|watermelon juice|pineapple juice|grape juice","juice|favourite|favorite|like|love|drink","My favourite juice is orange juice."],
["What do you like to do in the park?","swing|slide|running|cycling|playing football|seesaw|climbing|skating","park|like to|love to|play","In the park I like the swing."],
["What is your favourite bird?","parrot|peacock|pigeon|sparrow|eagle|owl|penguin|duck|flamingo|kingfisher","bird|favourite|favorite|like|love|best","My favourite bird is a parrot."],
["What is your favourite flower?","rose|jasmine|lily|lotus|sunflower|marigold|tulip|daisy|hibiscus","flower|favourite|favorite|like|love|best","My favourite flower is a rose."],
["What flavour cake do you want for your birthday?","chocolate|vanilla|strawberry|pineapple|butterscotch|red velvet|mango","birthday|cake|flavour|flavor|want","I want a chocolate cake for my birthday."],
["What is your favourite movie?","movie|film|cartoon movie|animation","favourite|favorite|like|love|watch|best","My favourite movie is an animation film."],
["What is your favourite number?","@number","number|favourite|favorite|like|lucky","My favourite number is five always."],
["What is your favourite letter?","letter a|letter b|letter c|letter d|letter e|letter f|letter g|letter h|letter i|letter j|letter k|letter l|letter m|letter n|letter o|letter p|letter q|letter r|letter s|letter t|letter u|letter v|letter w|letter x|letter y|letter z","favourite|favorite|letter|like|love","My favourite letter is letter A."],
["What is your favourite season?","@season","season|favourite|favorite|like|love|best","My favourite season is winter time."],
["What is your favourite festival?","diwali|christmas|eid|pongal|onam|holi|new year|ramadan","festival|favourite|favorite|like|love|celebrate","My favourite festival is Diwali day."],
["Which sport do you like to play?","@sport","play|like|love|favourite|favorite|sport","I like to play football daily."],
["How old are you?","@number","years old|year old|age|i am|im","I am eight years old today."],
["In which class do you study?","@number","class|grade|study in|standard","I study in class five now."],
["What is your favourite vehicle?","car|bus|train|aeroplane|airplane|bicycle|boat|truck|helicopter|rocket","vehicle|favourite|favorite|like|love|best","My favourite vehicle is a train."],
["What do you want to become when you grow up?","@job|astronaut|singer|dancer|cricketer|footballer|artist","become|grow up|want to be|dream","I want to become a doctor."],
["What is your favourite rhyme or song?","rhyme|song|twinkle|baa baa|johny|wheels on the bus","favourite|favorite|like|love|sing|best","My favourite rhyme is Twinkle Twinkle."],
["Do you like going to school?","@yesno|school","like|love|hate|enjoy","Yes, I like going to school."],
["What is your favourite dress colour?","@colour","dress|favourite|favorite|like|love|wear","My favourite dress colour is red."],
["Which place do you want to visit?","@place|zoo|beach|park|water park|museum|aquarium","visit|want to go|dream|like to go","I want to visit the zoo."]
]};

const BOT_NAMES=["Bala","Chitra","David","Elena","Farhan","Grace","Hari","Imran","Jasmine","Kiran","Lakshmi","Manoj","Nisha","Omar","Priya","Raj","Sara","Thomas","Uma","Victor","Anita","Benny","Celia","Deepak","Elsa","Felix","Geeta","Hassan","Indu","Joseph","Kavya","Leo","Meena","Nikhil","Oviya","Paul","Rani","Sunil","Tara","Umesh","Vimal","Wendy","Xavier","Yasmin","Zubin","Amal","Bina","Cyril","Divya"];
const BOT_SENTENCES=[
"I enjoy walking in the park.","The rain sounded lovely last night.","Our bus arrived early this morning.","Mother is cooking something delicious today.","The school bell rang very loudly.","Fresh flowers are blooming in the garden.","Waves were crashing on the beach.","I borrowed a story book yesterday.","The bicycle bell sounds very cheerful.","Stars were shining brightly last night.","Steam is rising from the cup.","Children are playing near the gate.","The market was crowded this evening.","A gentle breeze moved the curtains.","We planted a small tree yesterday.","The train journey felt very peaceful.","Birds were singing outside my window.","Grandmother told us a funny story.","The library was quiet and cool.","I watered the plants this morning.","Clouds are drifting across the sky.","The puppy slept under the chair.","We celebrated with cake and balloons.","The road looked clean after rain.","My neighbour waved from the balcony.","The clock struck twelve at noon.","I folded the clothes very neatly.","Sunlight filled the whole living room.","The shopkeeper smiled and said hello.","We watched the sunset from the terrace.","A kite was flying very high.","The soup smelled wonderful and warm.","I practised my handwriting this afternoon.","The garden hose sprayed everywhere suddenly.","Music was playing in the hall.","We packed our bags for tomorrow.","The cat chased a falling leaf.","Fresh bread tastes amazing with butter.","The meeting room felt bright today.","I cleaned my desk before lunch.","Raindrops danced on the window pane.","The children laughed during the story.","Our team finished the work early.","The moon looked round and golden.","I stretched my arms and smiled.","The festival lights looked truly beautiful.","We shared snacks during the break.","The river flowed calmly under the bridge.","I wrote a letter to my cousin.","The playground was full of laughter.","A butterfly landed on the flower.","The evening sky turned soft orange.","We learned a new song today.","The puppy wagged its tail happily.","I arranged the books on the shelf.","The wind carried the smell of jasmine.","Our class painted a colourful poster.","The kettle whistled in the kitchen.","I took a deep breath and relaxed.","The street lights came on early."
];
const INCOMPLETE_ENDINGS=new Set("to and the a an in on with for because my your his her our their of at by from into about if when while but or so as than very really just also will would can could should am are was were be been being have has had do does did that this these those".split(" "));
const VERBS=new Set(("is are am was were be been being have has had do does did can could will would shall should may might must "+
"enjoy enjoys enjoyed walking walk walks walked sound sounds sounded arrive arrives arrived cooking cook cooks cooked ring rings rang bloom blooms bloomed crash crashes crashed borrow borrows borrowed shine shines shone rising rise rises play plays played crowded plant plants planted feel feels felt sing sings sang tell tells told water waters watered drift drifts drifted sleep sleeps slept celebrate celebrates celebrated look looks looked wave waves waved strike strikes struck fold folds folded fill fills filled smile smiles smiled watch watches watched fly flies flew smell smells smelled practise practises practised spray sprays sprayed pack packs packed chase chases chased taste tastes tasted clean cleans cleaned dance dances danced laugh laughs laughed finish finishes finished stretch stretches stretched share shares shared flow flows flowed write writes wrote land lands landed turn turns turned learn learns learned wag wags wagged arrange arranges arranged carry carries carried paint paints painted whistle whistles whistled take takes took relax relaxes relaxed come comes came go goes went gone get gets got make makes made say says said see sees saw know knows knew think thinks thought want wants wanted like likes liked love loves loved prefer prefers preferred live lives lived born stay stays stayed work works worked travel travels travelled drink drinks drank eat eats ate read reads reading speak speaks spoke call calls called help helps helped give gives gave bring brings brought keep keeps kept let lets put puts set sets sit sits sat stand stands stood run runs ran drive drives drove ride rides rode swim swims swam sing dance draw draws drew build builds built buy buys bought sell sells sold open opens opened close closes closed start starts started stop stops stopped wait waits waited listen listens listened talk talks talked ask asks asked answer answers answered visit visits visited meet meets met join joins joined win wins won lose loses lost try tries tried use uses used find finds found leave leaves left move moves moved change changes changed happen happens happened follow follows followed show shows showed hear hears heard grow grows grew fall falls fell cut cuts send sends sent build teach teaches taught catch catches caught choose chooses chose wear wears wore break breaks broke spend spends spent rise win teach grow draw choose "+
"wake wakes woke value values valued reach reaches reached study studies studied become becomes became motivate motivates attended attend attends present presents commute commutes improve improves support supports respect respects trust trusts believe believes hope hopes wish wishes dream dreams plan plans planned decide decides remember remembers understand understands count counts spell spells care cares matter matters belong belongs seem seems remain remains return returns enter enters climb climbs jump jumps kick kicks throw throws hold holds push pushes pull pulls lock locks switch switches begin begins began end ends continue continues repeat repeats increase increases reduce reduces save saves earn earns pay pays cost costs order orders book books cancel cancels confirm confirms check checks test tests fix fixes wash washes bake bakes boil boils fry fries mix mixes pour pours serve serves invite invites welcome welcomes thank thanks greet greets cry cries shout shouts whisper whispers notice notices imagine imagines wonder wonders guess guesses expect expects agree agrees promise promises offer offers accept accepts allow allows avoid avoids hate hates miss misses need needs require requires deserve deserves prepare prepares complete completes respond responds attend").split(/\s+/));
function normalize(s){return String(s||"").toLowerCase().replace(/['’]/g,"").replace(/[^a-z0-9\s]/g," ").replace(/\s+/g," ").trim();}
function wordsOf(s){const n=normalize(s);return n?n.split(" "):[];}
function expandVals(v){return v.split("|").map(x=>x.startsWith("@")?VALS[x.slice(1)]:x).join("|");}
function phraseHit(norm,alts){
  const padded=" "+norm+" ";
  return alts.split("|").some(a=>{
    a=a.trim(); if(!a) return false;
    if(a==="\\d+") return /(^|\s)\d+(\s|$)/.test(padded);
    return padded.includes(" "+a+" ");
  });
}
function isGibberishWord(w){
  if(w.length<3) return false;
  if(/qwert|asdf|zxcv|hjkl|poiuy|lkjhg/.test(w)) return true;
  if(/(.)\1\1/.test(w)) return true;
  const hasVowel=/[aeiou]/.test(w);
  const yVowel=/^[^aeiou]*y[^aeiou]*$/.test(w)&&/^(gym|rhythm|myth|hymn|lynx|gypsy|by|my|try|fly|cry|dry|shy|sky|why)$/.test(w);
  if(!hasVowel&&!yVowel) return true;
  if(/[^aeiouy]{6,}/.test(w)) return true;
  return false;
}
function validateReply(text,question,usedReplies){
  const norm=normalize(text), words=norm?norm.split(" "):[];
  if(!words.length) return {ok:false,code:"no-reply",reason:"No reply in time ⏱"};
  if(words.length<4) return {ok:false,code:"too-short",reason:"Too short — one word / under 4 words ❌"};
  const gib=words.filter(isGibberishWord).length;
  const unique=new Set(words).size;
  if(gib>=2||gib/words.length>=0.4||(words.length>=5&&unique<=2))
    return {ok:false,code:"gibberish",reason:"Gibberish text — knocked out 🤖"};
  const last=words[words.length-1];
  const hasVerb=words.some(w=>VERBS.has(w)||(w.length>4&&/(ed|ing)$/.test(w)));
  const letterEnding=last.length===1&&words[words.length-2]==="letter";
  if((INCOMPLETE_ENDINGS.has(last)&&!letterEnding)||!hasVerb)
    return {ok:false,code:"incomplete",reason:"Incomplete sentence — knocked out ✂️"};
  if(usedReplies&&usedReplies.has(norm))
    return {ok:false,code:"repeated",reason:"Same reply repeated — knocked out 🔁"};
  if(question){
    const vals=expandVals(question[1]), frames=question[2];
    const startsYesNo=question[1].includes("@yesno")&&["yes","yeah","yep","no","nope"].includes(words[0]);
    const startsWithAnswer=phraseHit(words.slice(0,1).join(" "),vals)&&["is","are","was","were","seems"].includes(words[1]||"");
    if(startsYesNo||startsWithAnswer||(phraseHit(norm,vals)&&phraseHit(norm,frames)))
      return {ok:false,code:"answered",reason:"You answered the question — knocked out 🎯"};
  }
  return {ok:true,code:"ok",reason:"Safe! You did not answer ✅"};
}
function gameOutcome(mode,roundNum,fixedCount,aliveNames,knockedThisRoundNames){
  if(aliveNames.length===0)
    return {kind:"joint",winners:knockedThisRoundNames.slice(),message:"Everyone left was knocked out in the same final round — they are joint winners!"};
  if(aliveNames.length===1)
    return {kind:"last",winners:aliveNames.slice(),message:"Only one player remains standing!"};
  if(mode==="fixed"&&roundNum>=fixedCount)
    return {kind:"survivors",winners:aliveNames.slice(),message:"All survivors after "+fixedCount+" question"+(fixedCount===1?"":"s")+" are winners!"};
  return null;
}
function resolveOpponentSettings(playAgainst,botCountRaw){
  if(playAgainst==="solo") return {ok:true,computer:false,bots:0,total:1,error:""};
  const n=Number(botCountRaw);
  if(!Number.isInteger(n)||n<1||n>49)
    return {ok:false,computer:true,bots:0,total:1,error:"Please enter number of computer players between 1 and 49."};
  return {ok:true,computer:true,bots:n,total:n+1,error:""};
}
function soloOutcome(mode,roundNum,fixedCount,meAlive){
  if(!meAlive)
    return {kind:"solo-out",winners:[],survived:Math.max(0,roundNum-1),
      message:"Knocked out in question "+roundNum+". You survived "+Math.max(0,roundNum-1)+" question"+(roundNum-1===1?"":"s")+"."};
  if(mode==="fixed"&&roundNum>=fixedCount)
    return {kind:"solo-win",winners:["Augustine"],survived:fixedCount,
      message:"You survived all "+fixedCount+" question"+(fixedCount===1?"":"s")+" — you win!"};
  return null; /* solo knockout mode: keep going until knocked out */
}
function playerLabel(name,me,computer){
  return name+(me?" (you)":computer?" \u{1F916}":"");
}
/* Points: safe reply only. 100 base + speed bonus capped at 50, so the
   fastest possible round (150) can never outweigh surviving 2 rounds (200).
   Answered/repeated/gibberish/incomplete/no-reply all earn 0 via ok=false. */
function pointsForReply(ok,secondsLeft,secondsTotal){
  if(!ok) return 0;
  const total=Number(secondsTotal)>0?Number(secondsTotal):1;
  const frac=Math.min(1,Math.max(0,(Number(secondsLeft)||0)/total));
  return 100+Math.round(50*frac);
}
function rankPlayers(players){
  return players.slice().sort((a,b)=>
    ((b.points||0)-(a.points||0)) ||
    ((b.alive?1:0)-(a.alive?1:0)) ||
    String(a.name).localeCompare(String(b.name)));
}
/* Host ends anytime: winner = highest points among players still alive
   (tie = joint winners). Pure: does not mutate points, so an unfinished
   current round is naturally ignored by the caller not resolving it. */
function endGameOutcome(players){
  const alive=players.filter(p=>p.alive);
  const pool=alive.length?alive:players;
  const top=pool.length?Math.max(...pool.map(p=>p.points||0)):0;
  const winners=pool.filter(p=>(p.points||0)===top).map(p=>p.name);
  return {kind:"host-ended",winners:winners,points:top,noAlive:!alive.length,
    message:alive.length
      ?"Game ended by host — winner by highest points ("+top+" pts) among players still alive."
      :"Game ended by host — no player was still alive, so highest points overall ("+top+" pts) wins."};
}
function faultChance(mode,roundNum){
  if(mode==="fixed") return 0.07;
  return Math.min(0.38,0.13+Math.max(0,roundNum-8)*0.02);
}
function shuffled(arr,rand){
  const a=arr.slice(); rand=rand||Math.random;
  for(let i=a.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[a[i],a[j]]=[a[j],a[i]];}
  return a;
}
const FAULT_TEXT={
  incomplete:["I am planning to","I was going to the","We will talk about","She told me that","I want to go with","They were waiting for"],
  gibberish:["ssdkkj vggcss hhh hhsar","qwerty asdfgh zxcvbn plokm","blorp zzzqq xxyy kkkk","hhh ggg fff ddd sss"],
  "too-short":["Okay then","Blue","Yes please","Not now"]
};
/* ================= LOGIC END ================= */
module.exports={QUESTIONS,BOT_NAMES,BOT_SENTENCES,FAULT_TEXT,validateReply,gameOutcome,soloOutcome,normalize,pointsForReply,rankPlayers,endGameOutcome,faultChance,shuffled};
