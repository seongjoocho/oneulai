// 오늘의AI (OneulAI) collector — 지원국(국가 사용 가능) 파서 · 상태 규칙
// 공식 지원국 페이지만 사용한다 (Anthropic · OpenAI · Google Gemini).
//  · 국가명 → ISO 3166-1 alpha-2 매핑: mledoze/countries 데이터셋(2026-12-27)의 common/official/altSpellings
//    + 공식 페이지 표기 보정(Cabo Verde, Türkiye 등). 런타임 의존성 0.
//  · verifiedAt 이 30일을 넘기거나 sourceUrl·verifiedAt 이 비면 '공식 확인 필요'로 자동 강등.
//  · 접속 위치 추정·VPN 안내 없음.

export const REGION_TTL_DAYS = 30;

export const REGION_PROVIDERS = {
  anthropic: {
    name: 'Anthropic (Claude)',
    sourceUrl: 'https://www.anthropic.com/legal/supported-regions',
    scope: 'list',
  },
  openai: {
    name: 'OpenAI (ChatGPT)',
    sourceUrl: 'https://help.openai.com/en/articles/7947663-chatgpt-and-openai-api-supported-countries-and-territories',
    scope: 'list',
  },
  google: {
    name: 'Google (Gemini)',
    sourceUrl: 'https://support.google.com/gemini/answer/13575153?hl=en',
    scope: 'global',      // 공식 문서: "over 230 countries and territories"
  },
};

export function normCountryName(s = '') {
  let t = String(s ?? '')
    .replace(/\u2019/g, "'")
    .replace(/\(.*?\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .replace(/^the /, '')
    .replace(/&/g, 'and');
  return t.replace(/[^a-z0-9]+/g, '');
}

const NAME_TO_ISO2 = {"aw":"AW","aruba":"AW","islamicrepublicofafghanistan":"AF","af":"AF","afghanistan":"AF","afnistn":"AF","ao":"AO","republicofangola":"AO","repblicadeangola":"AO","publikadeanla":"AO","angola":"AO","ai":"AI","anguilla":"AI","ax":"AX","landislands":"AX","aaland":"AX","ahvenanmaa":"AX","aland":"AX","shqipri":"AL","republicofalbania":"AL","al":"AL","shqipnia":"AL","shqipria":"AL","albania":"AL","andorra":"AD","principalityofandorra":"AD","principatdandorra":"AD","ad":"AD","unitedarabemirates":"AE","uae":"AE","emirates":"AE","ae":"AE","repblicaargentina":"AR","argentinerepublic":"AR","argentina":"AR","ar":"AR","am":"AM","armenia":"AM","hayastan":"AM","republicofarmenia":"AM","smoaamelika":"AS","amerikasmoa":"AS","americansamoa":"AS","as":"AS","amelikasmoa":"AS","aq":"AQ","antarctica":"AQ","frenchsouthernterritories":"TF","territoryofthefrenchsouthernandantarcticlands":"TF","frenchsouthernandantarcticlands":"TF","tf":"TF","antiguaandbarbuda":"AG","ag":"AG","au":"AU","commonwealthofaustralia":"AU","australia":"AU","at":"AT","osterreich":"AT","republicofaustria":"AT","austria":"AT","oesterreich":"AT","republicofazerbaijan":"AZ","azrbaycanrespublikas":"AZ","az":"AZ","azerbaijan":"AZ","rpubliqueduburundi":"BI","republikayuburundi":"BI","republicofburundi":"BI","burundi":"BI","bi":"BI","kingdomofbelgium":"BE","belgium":"BE","royaumedebelgique":"BE","be":"BE","knigreichbelgien":"BE","belgien":"BE","belgique":"BE","belgi":"BE","koninkrijkbelgi":"BE","belgie":"BE","benin":"BJ","rpubliquedubnin":"BJ","bj":"BJ","republicofbenin":"BJ","bf":"BF","burkinafaso":"BF","peoplesrepublicofbangladesh":"BD","bangladesh":"BD","bd":"BD","gnprjatntribangladesh":"BD","bg":"BG","bulgaria":"BG","republicofbulgaria":"BG","kingdomofbahrain":"BH","bh":"BH","mamlakatalbarayn":"BH","bahrain":"BH","commonwealthofthebahamas":"BS","bahamas":"BS","bs":"BS","bosniaandherzegovina":"BA","ba":"BA","bosniaherzegovina":"BA","bl":"BL","collectivitdesaintbarthlemy":"BL","collectivityofsaintbarthlemy":"BL","stbarthelemy":"BL","saintbarthlemy":"BL","sthelenaascensionandtristandacunha":"SH","sainthelena":"SH","sainthelenaascensionandtristandacunha":"SH","republicofbelarus":"BY","bielaru":"BY","by":"BY","belarus":"BY","bz":"BZ","belize":"BZ","bermuda":"BM","bermudas":"BM","bm":"BM","islandsofbermuda":"BM","somersisles":"BM","wuliwya":"BO","boliviaplurinationalstateof":"BO","estadoplurinacionaldebolivia":"BO","wuliwyasuyu":"BO","tetvolvia":"BO","bolivia":"BO","buliwya":"BO","buliwyamamallaqta":"BO","plurinationalstateofbolivia":"BO","bo":"BO","bonairesinteustatiusandsaba":"BQ","caribbeannetherlands":"BQ","besislands":"BQ","federativerepublicofbrazil":"BR","brasil":"BR","repblicafederativadobrasil":"BR","brazil":"BR","br":"BR","bb":"BB","barbados":"BB","bn":"BN","nationofbruneiabodeofpeace":"BN","abodeofpeace":"BN","brunei":"BN","nationofbrunei":"BN","bruneidarussalam":"BN","bhutan":"BT","bt":"BT","kingdomofbhutan":"BT","bv":"BV","bouvetisland":"BV","bouvetya":"BV","lefatshelabotswana":"BW","republicofbotswana":"BW","bw":"BW","botswana":"BW","rpubliquecentrafricaine":"CF","centralafricanrepublic":"CF","cf":"CF","canada":"CA","ca":"CA","cocosislands":"CC","cc":"CC","keelingislands":"CC","territoryofthecocosislands":"CC","swissconfederation":"CH","svizzera":"CH","switzerland":"CH","schweiz":"CH","ch":"CH","svizra":"CH","suisse":"CH","republicofchile":"CL","cl":"CL","repblicadechile":"CL","chile":"CL","zhnghurnmngnghgu":"CN","cn":"CN","china":"CN","peoplesrepublicofchina":"CN","zhonghua":"CN","zhongguo":"CN","zhnggu":"CN","republicofctedivoire":"CI","rpubliquedectedivoire":"CI","cotedivoire":"CI","ctedivoire":"CI","ci":"CI","ivorycoast":"CI","rpubliqueducameroun":"CM","cm":"CM","cameroon":"CM","republicofcameroon":"CM","drcongo":"CD","cd":"CD","congothedemocraticrepublicofthe":"CD","democraticrepublicofthecongo":"CD","congokinshasa":"CD","drc":"CD","democraticrepublicofcongo":"CD","congobrazzaville":"CG","republicofthecongo":"CG","cg":"CG","congo":"CG","cookislands":"CK","ck":"CK","kkiirani":"CK","co":"CO","colombia":"CO","republicofcolombia":"CO","repblicadecolombia":"CO","comoros":"KM","unionofthecomoros":"KM","uniondescomores":"KM","udzimawakomori":"KM","alittidalqumur":"KM","km":"KM","capeverde":"CV","cv":"CV","republicofcaboverde":"CV","repblicadecaboverde":"CV","repblicadecostarica":"CR","cr":"CR","republicofcostarica":"CR","costarica":"CR","cuba":"CU","cu":"CU","repblicadecuba":"CU","republicofcuba":"CU","krsou":"CW","landcuraao":"CW","curacao":"CW","paiskrsou":"CW","countryofcuraao":"CW","cw":"CW","curaao":"CW","territoryofchristmasisland":"CX","christmasisland":"CX","cx":"CX","ky":"KY","caymanislands":"KY","kpros":"CY","republicofcyprus":"CY","cyprus":"CY","cy":"CY","kbrscumhuriyeti":"CY","kbrs":"CY","czechia":"CZ","cz":"CZ","esko":"CZ","eskrepublika":"CZ","czechrepublic":"CZ","germany":"DE","de":"DE","bundesrepublikdeutschland":"DE","federalrepublicofgermany":"DE","jabuuti":"DJ","jamhuuriyaddajabuuti":"DJ","djibouti":"DJ","gabuuti":"DJ","gabuutihummuuno":"DJ","dj":"DJ","rpubliquededjibouti":"DJ","republicofdjibouti":"DJ","dominique":"DM","dm":"DM","dominica":"DM","waitukubuli":"DM","commonwealthofdominica":"DM","kingdomofdenmark":"DK","dk":"DK","danmark":"DK","denmark":"DK","kongerigetdanmark":"DK","dominicanrepublic":"DO","do":"DO","dz":"DZ","algeria":"DZ","dzayer":"DZ","peoplesdemocraticrepublicofalgeria":"DZ","algrie":"DZ","republicofecuador":"EC","repblicadelecuador":"EC","ecuador":"EC","ec":"EC","arabrepublicofegypt":"EG","egypt":"EG","eg":"EG","ertr":"ER","stateoferitrea":"ER","er":"ER","eritrea":"ER","iritriy":"ER","dawlatiritriy":"ER","tanerofttutrimt":"EH","eh":"EH","sahrawiarabdemocraticrepublic":"EH","westernsahara":"EH","reinodeespaa":"ES","kingdomofspain":"ES","es":"ES","spain":"ES","estonia":"EE","republicofestonia":"EE","ee":"EE","eesti":"EE","eestivabariik":"EE","tyy":"ET","et":"ET","federaldemocraticrepublicofethiopia":"ET","ethiopia":"ET","finland":"FI","suomentasavalta":"FI","fi":"FI","republikenfinland":"FI","suomi":"FI","republicoffinland":"FI","viti":"FJ","fj":"FJ","matanitukoviti":"FJ","fijgaarjya":"FJ","fiji":"FJ","republicoffiji":"FJ","islasmalvinas":"FK","falklandislands":"FK","fk":"FK","fr":"FR","france":"FR","frenchrepublic":"FR","rpubliquefranaise":"FR","fo":"FO","froyar":"FO","frerne":"FO","faeroeislands":"FO","faroeislands":"FO","fm":"FM","federatedstatesofmicronesia":"FM","micronesia":"FM","micronesiafederatedstatesof":"FM","ga":"GA","gabon":"GA","gaboneserepublic":"GA","rpubliquegabonaise":"GA","unitedkingdom":"GB","gb":"GB","unitedkingdomofgreatbritainandnorthernireland":"GB","uk":"GB","greatbritain":"GB","georgia":"GE","ge":"GE","sakartvelo":"GE","guernsey":"GG","bailiwickofguernsey":"GG","gg":"GG","bailliagedeguernesey":"GG","ghana":"GH","republicofghana":"GH","gh":"GH","gibraltar":"GI","gi":"GI","rpubliquedeguine":"GN","gn":"GN","republicofguinea":"GN","guinea":"GN","gwadloup":"GP","guadeloupe":"GP","gp":"GP","republicofthegambia":"GM","gambia":"GM","gm":"GM","guineabissau":"GW","republicofguineabissau":"GW","gw":"GW","repblicadaguinbissau":"GW","republicofequatorialguinea":"GQ","repblicadeguineaecuatorial":"GQ","equatorialguinea":"GQ","rpubliquedeguinequatoriale":"GQ","gq":"GQ","repblicadaguinequatorial":"GQ","ellda":"GR","gr":"GR","hellenicrepublic":"GR","greece":"GR","gd":"GD","grenada":"GD","gl":"GL","greenland":"GL","grnland":"GL","republicofguatemala":"GT","gt":"GT","guatemala":"GT","guiana":"GF","guyane":"GF","frenchguiana":"GF","gf":"GF","guhn":"GU","guam":"GU","gu":"GU","gy":"GY","guyana":"GY","cooperativerepublicofguyana":"GY","hongkong":"HK","hk":"HK","hongkongspecialadministrativeregionofthepeoplesrepublicofchina":"HK","heardislandandmcdonaldislands":"HM","hm":"HM","republicofhonduras":"HN","repblicadehonduras":"HN","hn":"HN","honduras":"HN","republicofcroatia":"HR","croatia":"HR","hr":"HR","republikahrvatska":"HR","hrvatska":"HR","haiti":"HT","repiblikayiti":"HT","republicofhaiti":"HT","ht":"HT","rpubliquedhati":"HT","hungary":"HU","hu":"HU","id":"ID","republicofindonesia":"ID","indonesia":"ID","republikindonesia":"ID","ellanvannin":"IM","isleofman":"IM","im":"IM","mann":"IM","mannin":"IM","in":"IN","india":"IN","bhrat":"IN","bharatganrajya":"IN","republicofindia":"IN","io":"IO","britishindianoceanterritory":"IO","ire":"IE","republicofireland":"IE","poblachtnahireann":"IE","ie":"IE","ireland":"IE","iranislamicrepublicof":"IR","islamicrepublicofiran":"IR","ir":"IR","jomhuriyeeslmiyeirn":"IR","iran":"IR","iraq":"IQ","republicofiraq":"IQ","jumhriyyatalirq":"IQ","iq":"IQ","lveldisland":"IS","iceland":"IS","republicoficeland":"IS","is":"IS","island":"IS","israel":"IL","mednatyisrel":"IL","il":"IL","stateofisrael":"IL","italy":"IT","repubblicaitaliana":"IT","italianrepublic":"IT","it":"IT","jamaica":"JM","jm":"JM","je":"JE","bailiwickofjersey":"JE","jersey":"JE","bailliagedejersey":"JE","bailliagedjrri":"JE","jordan":"JO","almamlakahalurdunyahalhshimyah":"JO","hashemitekingdomofjordan":"JO","jo":"JO","jp":"JP","japan":"JP","nippon":"JP","nihon":"JP","republicofkazakhstan":"KZ","kazakhstan":"KZ","qazaqstanrespublkas":"KZ","respublikakazakhstan":"KZ","qazaqstan":"KZ","kz":"KZ","jamhuriyakenya":"KE","ke":"KE","republicofkenya":"KE","kenya":"KE","kyrgyzrepublic":"KG","kyrgyzstan":"KG","kg":"KG","kyrgyzrespublikasy":"KG","kingdomofcambodia":"KH","cambodia":"KH","kh":"KH","kiribati":"KI","ribaberikikiribati":"KI","independentandsovereignrepublicofkiribati":"KI","republicofkiribati":"KI","ki":"KI","kn":"KN","federationofsaintchristopherandnevis":"KN","saintkittsandnevis":"KN","korearepublicof":"KR","kr":"KR","southkorea":"KR","republicofkorea":"KR","xk":"XK","republicofkosovo":"XK","kosovo":"XK","kw":"KW","dawlatalkuwait":"KW","kuwait":"KW","stateofkuwait":"KW","lao":"LA","la":"LA","laos":"LA","laopeoplesdemocraticrepublic":"LA","sathalanalatpaxathipataipaxaxonlao":"LA","lebanon":"LB","aljumhryahallibnnyah":"LB","lebaneserepublic":"LB","lb":"LB","liberia":"LR","lr":"LR","republicofliberia":"LR","dawlatlibya":"LY","libya":"LY","ly":"LY","stateoflibya":"LY","lc":"LC","saintlucia":"LC","li":"LI","frstentumliechtenstein":"LI","principalityofliechtenstein":"LI","liechtenstein":"LI","srilanka":"LK","lk":"LK","democraticsocialistrepublicofsrilanka":"LK","ilakai":"LK","lesotho":"LS","ls":"LS","kingdomoflesotho":"LS","musooalesotho":"LS","lithuania":"LT","lietuvosrespublika":"LT","republicoflithuania":"LT","lt":"LT","groussherzogtumltzebuerg":"LU","lu":"LU","grandduchyofluxembourg":"LU","luxembourg":"LU","grandduchdeluxembourg":"LU","groherzogtumluxemburg":"LU","lv":"LV","republicoflatvia":"LV","latvia":"LV","latvijasrepublika":"LV","regioadministrativaespecialdemacaudarepblicapopulardachina":"MO","macao":"MO","mo":"MO","macaospecialadministrativeregionofthepeoplesrepublicofchina":"MO","macau":"MO","mf":"MF","saintmartin":"MF","collectivitdesaintmartin":"MF","collectivityofsaintmartin":"MF","kingdomofmorocco":"MA","almamlakahalmaribiyah":"MA","morocco":"MA","ma":"MA","principautdemonaco":"MC","mc":"MC","principalityofmonaco":"MC","monaco":"MC","moldovarepublicof":"MD","md":"MD","republicofmoldova":"MD","moldova":"MD","republicamoldova":"MD","rpubliquedemadagascar":"MG","mg":"MG","repoblikanimadagasikara":"MG","madagascar":"MG","republicofmadagascar":"MG","maldives":"MV","maldiveislands":"MV","mv":"MV","republicofthemaldives":"MV","dhivehiraajjeygejumhooriyya":"MV","estadosunidosmexicanos":"MX","unitedmexicanstates":"MX","mx":"MX","mexico":"MX","mexicanos":"MX","mh":"MH","aolepnaorkinmaje":"MH","republicofthemarshallislands":"MH","marshallislands":"MH","macedoniatheformeryugoslavrepublicof":"MK","macedonia":"MK","republicofnorthmacedonia":"MK","formeryugoslavrepublicofmacedonia":"MK","northmacedonia":"MK","mk":"MK","mali":"ML","rpubliquedumali":"ML","republicofmali":"ML","ml":"ML","repubblikatamalta":"MT","malta":"MT","republicofmalta":"MT","mt":"MT","pyidaunzuthanmdamymanainngandaw":"MM","mm":"MM","burma":"MM","republicoftheunionofmyanmar":"MM","myanmar":"MM","montenegro":"ME","crnagora":"ME","me":"ME","mongolia":"MN","mn":"MN","northernmarianaislands":"MP","sankattansihanaislasmarinas":"MP","mp":"MP","commonwealthofthenorthernmarianaislands":"MP","mz":"MZ","republicofmozambique":"MZ","repblicademoambique":"MZ","mozambique":"MZ","mr":"MR","mauritania":"MR","islamicrepublicofmauritania":"MR","aljumhriyyahalislmiyyahalmrtniyyah":"MR","montserrat":"MS","ms":"MS","martinique":"MQ","mq":"MQ","mu":"MU","republicofmauritius":"MU","mauritius":"MU","rpubliquedemaurice":"MU","republicofmalawi":"MW","malawi":"MW","mw":"MW","my":"MY","malaysia":"MY","departmentofmayotte":"YT","yt":"YT","dpartementdemayotte":"YT","mayotte":"YT","na":"NA","namibia":"NA","namibi":"NA","republicofnamibia":"NA","newcaledonia":"NC","nc":"NC","nijar":"NE","republicofniger":"NE","ne":"NE","niger":"NE","teratriofnorfkailen":"NF","norfolkisland":"NF","nf":"NF","territoryofnorfolkisland":"NF","nijeriya":"NG","najr":"NG","ng":"NG","nigeria":"NG","federalrepublicofnigeria":"NG","nicaragua":"NI","repblicadenicaragua":"NI","ni":"NI","republicofnicaragua":"NI","niue":"NU","nu":"NU","kingdomofthenetherlands":"NL","netherlands":"NL","holland":"NL","nederland":"NL","nl":"NL","kingdomofnorway":"NO","norway":"NO","norge":"NO","noreg":"NO","no":"NO","kongeriketnoreg":"NO","kongeriketnorge":"NO","nepal":"NP","federaldemocraticrepublicofnepal":"NP","np":"NP","loktntrikganatantranepl":"NP","naoero":"NR","pleasantisland":"NR","nr":"NR","ripubliknaoero":"NR","republicofnauru":"NR","nauru":"NR","newzealand":"NZ","aotearoa":"NZ","nz":"NZ","oman":"OM","sultanateofoman":"OM","salanatumn":"OM","om":"OM","pkistn":"PK","pakistan":"PK","islmjumhriyaehpkistn":"PK","islamicrepublicofpakistan":"PK","pk":"PK","republicofpanama":"PA","repblicadepanam":"PA","panama":"PA","pa":"PA","pn":"PN","pitcairnislands":"PN","pitcairnhendersonducieandoenoislands":"PN","pitcairn":"PN","pitcairngroupofislands":"PN","repblicadelper":"PE","peru":"PE","pe":"PE","republicofperu":"PE","republicofthephilippines":"PH","philippines":"PH","repblikangpilipinas":"PH","ph":"PH","palau":"PW","republicofpalau":"PW","pw":"PW","beluuerabelau":"PW","independenstetbilongpapuaniugini":"PG","pg":"PG","independentstateofpapuanewguinea":"PG","papuanewguinea":"PG","republicofpoland":"PL","rzeczpospolitapolska":"PL","poland":"PL","pl":"PL","pr":"PR","estadolibreasociadodepuertorico":"PR","commonwealthofpuertorico":"PR","puertorico":"PR","dprk":"KP","koreademocraticpeoplesrepublicof":"KP","chosnminjujuiinminkonghwaguk":"KP","democraticpeoplesrepublicofkorea":"KP","northkorea":"KP","kp":"KP","repblicaportuguesa":"PT","pt":"PT","portugueserepublic":"PT","portugal":"PT","portuguesa":"PT","paraguay":"PY","py":"PY","republicofparaguay":"PY","tetparagui":"PY","repblicadelparaguay":"PY","ps":"PS","dawlatfilasin":"PS","palestinestateof":"PS","stateofpalestine":"PS","palestine":"PS","prnetiafarni":"PF","polynsiefranaise":"PF","pf":"PF","frenchpolynesia":"PF","qa":"QA","stateofqatar":"QA","dawlatqaar":"QA","qatar":"QA","re":"RE","reunion":"RE","runion":"RE","runionisland":"RE","ro":"RO","romnia":"RO","rumania":"RO","roumania":"RO","romania":"RO","russia":"RU","ru":"RU","russianfederation":"RU","rpubliquedurwanda":"RW","rw":"RW","repubulikayurwanda":"RW","rwanda":"RW","republicofrwanda":"RW","saudiarabia":"SA","sa":"SA","kingdomofsaudiarabia":"SA","almamlakahalarabiyyahassudiyyah":"SA","saudi":"SA","sd":"SD","sudan":"SD","republicofthesudan":"SD","jumhryatassdn":"SD","rpubliquedusngal":"SN","senegal":"SN","sn":"SN","republicofsenegal":"SN","singapore":"SG","singapura":"SG","sg":"SG","republicofsingapore":"SG","republiksingapura":"SG","southgeorgiaandthesouthsandwichislands":"GS","southgeorgia":"GS","gs":"GS","svalbardandjanmayenislands":"SJ","sj":"SJ","svalbardandjanmayen":"SJ","svalbardogjanmayen":"SJ","solomonislands":"SB","sb":"SB","sl":"SL","republicofsierraleone":"SL","sierraleone":"SL","republicofelsalvador":"SV","elsalvador":"SV","sv":"SV","repblicadeelsalvador":"SV","mostserenerepublicofsanmarino":"SM","sm":"SM","sanmarino":"SM","republicofsanmarino":"SM","repubblicadisanmarino":"SM","jumhriyyatamlalfiderliyya":"SO","somalia":"SO","federalrepublicofsomalia":"SO","jamhuuriyaddafederaalkasoomaaliya":"SO","aml":"SO","so":"SO","pm":"PM","saintpierreandmiquelon":"PM","collectivitterritorialedesaintpierreetmiquelon":"PM","rs":"RS","srbija":"RS","republicofserbia":"RS","republikasrbija":"RS","serbia":"RS","southsudan":"SS","republicofsouthsudan":"SS","ss":"SS","saotomeandprincipe":"ST","st":"ST","repblicademocrticadesotomeprncipe":"ST","democraticrepublicofsotomandprncipe":"ST","sotomandprncipe":"ST","republieksuriname":"SR","suriname":"SR","sr":"SR","republicofsuriname":"SR","sranangron":"SR","sarnam":"SR","sk":"SK","slovakrepublic":"SK","slovakia":"SK","slovenskrepublika":"SK","republikaslovenija":"SI","slovenia":"SI","si":"SI","republicofslovenia":"SI","se":"SE","kingdomofsweden":"SE","sweden":"SE","konungariketsverige":"SE","weswatini":"SZ","ngwane":"SZ","sz":"SZ","swaziland":"SZ","eswatini":"SZ","swatini":"SZ","umbusoweswatini":"SZ","kingdomofeswatini":"SZ","sintmaarten":"SX","sx":"SX","republicofseychelles":"SC","repibliksesel":"SC","rpubliquedesseychelles":"SC","seychelles":"SC","sc":"SC","syria":"SY","sy":"SY","aljumhryahalarabyahassryah":"SY","syrianarabrepublic":"SY","tc":"TC","turksandcaicosislands":"TC","td":"TD","rpubliquedutchad":"TD","republicofchad":"TD","chad":"TD","tchad":"TD","togolese":"TG","togoleserepublic":"TG","togo":"TG","rpubliquetogolaise":"TG","tg":"TG","th":"TH","kingdomofthailand":"TH","thai":"TH","thailand":"TH","ratchaanachakthai":"TH","prathet":"TH","toikiston":"TJ","umhuriyitoikiston":"TJ","republicoftajikistan":"TJ","tj":"TJ","tajikistan":"TJ","tokelau":"TK","tk":"TK","tm":"TM","turkmenistan":"TM","democraticrepublicoftimorleste":"TL","easttimor":"TL","timrlorosae":"TL","repblikademokrtikatimrleste":"TL","tl":"TL","timorleste":"TL","timor":"TL","timorlorosae":"TL","repblicademocrticadetimorleste":"TL","tonga":"TO","to":"TO","kingdomoftonga":"TO","republicoftrinidadandtobago":"TT","trinidadandtobago":"TT","tt":"TT","tunisia":"TN","tunisianrepublic":"TN","aljumhriyyahattnisiyyah":"TN","republicoftunisia":"TN","tn":"TN","republicofturkey":"TR","trkiye":"TR","turkiye":"TR","trkiyecumhuriyeti":"TR","republicoftrkiye":"TR","tr":"TR","tuvalu":"TV","tv":"TV","tiwn":"TW","republicofchina":"TW","taiwan":"TW","tw":"TW","chinesetaipei":"TW","zhnghumngu":"TW","jamhuriyamuunganowatanzania":"TZ","unitedrepublicoftanzania":"TZ","tanzaniaunitedrepublicof":"TZ","tz":"TZ","tanzania":"TZ","republicofuganda":"UG","uganda":"UG","jamhuriyauganda":"UG","ug":"UG","ua":"UA","ukraine":"UA","ukrayina":"UA","unitedstatesminoroutlyingislands":"UM","um":"UM","orientalrepublicofuruguay":"UY","uruguay":"UY","uy":"UY","repblicaorientaldeluruguay":"UY","usa":"US","unitedstates":"US","us":"US","unitedstatesofamerica":"US","uz":"UZ","republicofuzbekistan":"UZ","ozbekistonrespublikasi":"UZ","uzbekistan":"UZ","vaticancitystate":"VA","vatican":"VA","holysee":"VA","vaticancity":"VA","va":"VA","statodellacittdelvaticano":"VA","vc":"VC","saintvincentandthegrenadines":"VC","venezuelabolivarianrepublicof":"VE","venezuela":"VE","ve":"VE","repblicabolivarianadevenezuela":"VE","bolivarianrepublicofvenezuela":"VE","vg":"VG","virginislandsbritish":"VG","virginislands":"VG","britishvirginislands":"VG","unitedstatesvirginislands":"VI","virginislandsoftheunitedstates":"VI","virginislandsus":"VI","vi":"VI","vietnam":"VN","socialistrepublicofvietnam":"VN","cnghaxhichnghavitnam":"VN","vn":"VN","vanuatu":"VU","republicofvanuatu":"VU","rpubliquedevanuatu":"VU","ripablikblongvanuatu":"VU","vu":"VU","wallisandfutuna":"WF","wf":"WF","territoiredesleswallisetfutuna":"WF","territoryofthewallisandfutunaislands":"WF","malosaolototutoatasiosmoa":"WS","samoa":"WS","ws":"WS","independentstateofsamoa":"WS","yemenirepublic":"YE","yemen":"YE","aljumhriyyahalyamaniyyah":"YE","ye":"YE","republicofyemen":"YE","republicofsouthafrica":"ZA","suidafrika":"ZA","za":"ZA","rsa":"ZA","southafrica":"ZA","zambia":"ZM","republicofzambia":"ZM","zm":"ZM","republicofzimbabwe":"ZW","zw":"ZW","zimbabwe":"ZW","turkey":"TR","bruneivenezuela":"BN","saintbarthelemy":"BL","saintmartinfrenchpart":"MF","alandislands":"AX","caboverde":"CV","thebahamas":"BS","thegambia":"GM","congodemocraticrepublicof":"CD","hongkongsar":"HK","usvirginislands":"VI","mainlandchina":"CN","mainlandchinaworkspaceonly":"CN"};

function toCodes(items) {
  const out = [];
  const seen = new Set();
  for (const raw of items) {
    const c = NAME_TO_ISO2[normCountryName(raw)];
    if (!c || seen.has(c)) continue;
    seen.add(c);
    out.push(c);
  }
  return out;
}

function stripTags(s = '') {
  return String(s)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ');
}

function liTexts(html) {
  return Array.from(String(html).matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi))
    .map((m) => stripTags(m[1]).replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

/** Anthropic: <ul> … <li>South Korea</li> … </ul> */
export function parseAnthropicRegions(html) {
  const h = String(html || '');
  const i = h.indexOf('South Korea');
  if (i < 0) return [];
  const a = h.lastIndexOf('<ul', i);
  const b = h.indexOf('</ul>', i);
  if (a < 0 || b < 0 || b <= a) return [];
  return toCodes(liTexts(h.slice(a, b)));
}

/** OpenAI Help Center: 국가 목록이 <br/> 로 나열된 본문 — South Korea 앞뒤로 이어지는 국가명 구간만 취한다 */
export function parseOpenaiRegions(html) {
  const h = String(html || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '\n');
  const lines = h.split('\n').map((x) => stripTags(x).replace(/\s+/g, ' ').trim()).filter(Boolean);
  const k = lines.findIndex((x) => normCountryName(x) === 'southkorea');
  if (k < 0) return [];
  const has = (x) => !!NAME_TO_ISO2[normCountryName(x)];
  let lo = k;
  let hi = k;
  while (lo > 0 && has(lines[lo - 1])) lo -= 1;
  while (hi + 1 < lines.length && has(lines[hi + 1])) hi += 1;
  return toCodes(lines.slice(lo, hi + 1));
}

/** Google 지원센터: "Supported countries & territories" 표(table) 안의 <li> 목록 */
export function parseGoogleRegions(html) {
  const h = String(html || '');
  const i = h.indexOf('Supported countries');
  if (i < 0) return [];
  const j = h.indexOf('<table', i);
  const k = h.indexOf('</table>', j);
  if (j < 0 || k < 0 || k <= j) return [];
  return toCodes(liTexts(h.slice(j, k)));
}

export const REGION_PARSERS = {
  anthropic: parseAnthropicRegions,
  openai: parseOpenaiRegions,
  google: parseGoogleRegions,
};

/** 페이지 하나 → 공식 지원국 객체 */
export function buildRegionEntry(providerId, html, { verifiedAt }) {
  const info = REGION_PROVIDERS[providerId];
  if (!info) throw new Error(`알 수 없는 지원국 출처: ${providerId}`);
  const countries = REGION_PARSERS[providerId](html);
  if (!countries.length) throw new Error(`${providerId} 지원국 목록 파싱 실패`);
  return {
    name: info.name,
    sourceUrl: info.sourceUrl,
    scope: info.scope,
    verifiedAt,
    korea: countries.includes('KR'),
    count: countries.length,
    countries,
  };
}

/** 'YYYY-MM-DD' 두 날짜 사이 일수 (b - a). 잘못된 날짜면 null */
export function daysBetween(a, b) {
  const pa = Date.parse(`${a}T00:00:00Z`);
  const pb = Date.parse(`${b}T00:00:00Z`);
  if (!Number.isFinite(pa) || !Number.isFinite(pb)) return null;
  return Math.round((pb - pa) / 86400000);
}

/**
 * 지원국 상태 판정 — 앱(app.js)의 resolveRegion 과 같은 규칙.
 *  · sourceUrl·verifiedAt 누락 → needs_check
 *  · verifiedAt 30일 경과 → needs_check (stale)
 *  · korea === true  → scope 'global' 이면 global, 아니면 korea
 *  · korea === false → unavailable
 */
export function regionStatus(region, todayKst, { ttlDays = REGION_TTL_DAYS } = {}) {
  if (!region || typeof region !== 'object' || !region.sourceUrl || !region.verifiedAt) {
    return { status: 'needs_check', reason: 'missing', days: null };
  }
  const age = daysBetween(region.verifiedAt, todayKst);
  if (age == null) return { status: 'needs_check', reason: 'bad_date', days: null };
  if (age > ttlDays) return { status: 'needs_check', reason: 'stale', days: age };
  if (region.korea === true) {
    return { status: region.scope === 'global' ? 'global' : 'korea', reason: null, days: age };
  }
  if (region.korea === false) return { status: 'unavailable', reason: null, days: age };
  return { status: 'needs_check', reason: 'unknown', days: age };
}
