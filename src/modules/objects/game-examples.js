// Authored workshop examples. They run through the same parser as an
// external model. They are never appended to prompts or reported as trials.
export const assetExamples = {
  kestrel: {
    name: 'Kestrel · K7', label: 'Dron K7 · PS3', en: 'K7 drone · PS3',
    brief: 'Un dron de rescate naranja, dos turbinas que giran y una lente turquesa.',
    program: `finish(ps3)
module engine
housing=profile(1.17,.77,1.17,.68,.85,.77,1,.97,.86) | rotate(90,0,0) | paint(#B54B19) | material(paint) | detail(panel,4,#FFEAC4)
exhaust=profile(.82,.32,.82,.96,.96,.75,.9) | at(0,0,-.496) | rotate(90,0,0) | paint(#384354) | material(metal) | detail(flute,12)
guard=ring(1.14,.28) | at(0,0,.323) | paint(#D6802D) | material(paint)
throat=cylinder(.82,.08) | rotate(90,0,0) | at(0,0,.362) | paint(#101825) | material(rubber)
lining=hoop(.886,.052) | at(0,0,.448) | material(metal) | paint(#788791)
end
module fan
blade=extrude(.176,.324,.045,0,0,.25,.07,1,.86,.53,1) | at(0,.222,.421) | radial(10,z) | paint(#737C82) | material(metal)
hub=profile(.343,.134,.343,1,.99,.78,.28) | at(0,0,.47) | rotate(90,0,0) | paint(#667383) | material(metal)
cap=hex(.113,.046) | at(0,0,.551) | rotate(90,0,0) | paint(#D9DEDC) | material(metal)
end
core=bevel(1.7,1.21,1.37,.3) | paint(#263242) | material(metal)
armor=bevel(1.89,.9,1.491,.32) | at(0,.181,.02) | paint(#E1752D) | material(paint) | detail(panel,3,#F5F0D8)
roof=bevel(1.27,.152,.964) | top(armor,0,-.07) | paint(#EEE5CA) | material(paint) | detail(panel,4,#D47029)
cooler=bevel(.427,.047,.551) | at(.385,.777,-.035) | mirror(x) | paint(#435263) | material(metal) | detail(vents,5)
handle=curve(.075,-.342,.7,-.14,-.342,.874,-.14,-.311,.917,-.14,.31,.917,-.14,.342,.874,-.14,.342,.7,-.14) | paint(#455365) | material(metal)
grip=cylinder(.118,.49) | rotate(0,0,90) | at(0,.917,-.14) | paint(#1F2530) | material(rubber) | detail(grip,8)
neck=profile(1.145,.361,1.145,.76,1,1,.91,.89) | at(0,.063,.76) | rotate(90,0,0) | paint(#23313F) | material(metal) | detail(flute,16)
iris=profile(.981,.137,.981,.87,1,.927) | at(0,.063,.961) | rotate(90,0,0) | paint(#BDC9C9) | material(metal)
seal=ring(.898,.136) | at(0,.063,1.045) | paint(#0B1520) | material(rubber)
ticks=box(.026,.086,.041) | at(0,.504,1.041) | radial(18,z,iris) | paint(#283544)
glass=sphere(.72,.72,.36) | at(0,.063,1.028) | paint(#146385) | material(glass)
aperture=ring(.413,.075) | at(0,.063,1.176) | paint(#2DBDBE) | material(light)
pupil=sphere(.275,.275,.104) | at(0,.063,1.201) | paint(#041322) | material(glass)
point=sphere(.096) | at(-.041,.103,1.23) | paint(#9FFFFF) | material(light)
cheek=bevel(.29,.612,.107) | at(.666,.119,.791) | mirror(x) | paint(#EBE5D2) | material(paint) | detail(vents,5)
bolt=hex(.094,.09) | at(.677,.471,.728) | rotate(90,0,0) | mirror(x) | paint(#34414F) | material(metal)
jaw=bevel(1.291,.264,.378) | at(0,-.594,.617) | paint(#25313D) | material(metal)
badge=box(.618,.174,.022) | front(jaw) | print(sign,K7) | paint(#1A2835)
lamp=bevel(.21,.081,.056) | at(.474,-.595,.814) | mirror(x) | paint(#69FAEB) | material(light)
arms=bevel(3.43,.327,.676) | at(0,.08,-.11) | paint(#606573) | material(metal)
coupler=bevel(.254,.472,.79) | at(1.125,.081,-.15) | mirror(x) | paint(#EEE5CF) | material(paint)
railCap=bevel(.13,.281,.11) | at(1.113,.092,.259) | mirror(x) | paint(#475569) | material(rubber)
joint=cylinder(.55,.41) | at(1.169,.087,-.09) | mirror(x) | paint(#292E39) | material(rubber) | detail(flute,12)
rotor=engine() | at(1.811,.146,-.157) | mirror(x)
fans=fan() | at(1.811,.146,.42) | mirror(x) | spin(1.25s,z,each)
fin=extrude(.429,.701,.094,0,0,.61,.173,1,1,.697,.937,.1,.414) | at(1.936,.835,-.415) | mirror(x) | paint(#CF6423) | material(paint)
tab=extrude(.217,.125,.116,0,0,.68,.06,1,.97,.3,1) | at(1.994,.941,-.411) | mirror(x) | paint(#FFF3CB) | material(paint)
tip=bevel(.114,.112,.129) | at(2.093,1.093,-.404) | mirror(x) | paint(#77E5DC) | material(light)
claw=rod(.62,-.412,.396,1,-1.03,.63,.162,.11) | mirror(xz) | paint(#CCCFCA) | material(metal)
pad=bevel(.224,.211,.341,.26) | at(.746,-.605,.491) | rotate(-19,0,-29) | mirror(xz) | paint(#354454) | material(rubber)
boot=bevel(.277,.197,1.715,.4) | at(1.01,-1.052,0) | mirror(x) | paint(#2A3442) | material(rubber)
rail=bevel(.247,.108,1.62) | at(1.01,-.982,0) | mirror(x) | paint(#E88736) | material(paint)
pack=bevel(1.18,.86,.38,.16) | at(0,-.014,-.707) | paint(#6D7B84) | material(metal) | detail(circuit,4,#A7EDDA)
rodBase=cylinder(.159,.3) | at(-.659,.62,-.487) | paint(#263746) | material(rubber)
aerial=rod(-.659,.71,-.487,-.827,1.315,-.527,.036) | paint(#343A46) | material(metal)
beacon=sphere(.071) | at(-.827,1.315,-.527) | paint(#FD503C) | material(light)`,
  },
  mareas: {
    name: 'Aguja de mareas', label: 'Brújula alada · PS2+', en: 'Winged compass · PS2+',
    brief: 'Una brújula de latón con alas turquesa, rosa de los vientos y aguja móvil.',
    program: `finish(ps2plus)
case=profile(2.84,.42,2.84,.85,.98,1,.98,.92) | rotate(90,0,0) | paint(#80502B) | material(metal) | detail(flute,20)
ridge=hoop(2.88,2.88,.17) | at(0,0,.108) | paint(#E9AE54) | material(metal)
dial=cylinder(2.53,.1,2.53) | at(0,0,.21) | rotate(90,0,0) | paint(#102F48) | material(paint) | detail(inlay,8,#428E92)
lip=hoop(2.61,2.61,.12) | at(0,0,.252) | paint(#F4CF82) | material(metal)
minute=box(.026,.092,.032) | at(0,1.15,.269) | radial(32,z,dial) | paint(#F6E2A3) | material(metal)
hour=extrude(.12,.27,.055,0,1,.35,.29,0,0,-.35,.29) | at(0,1.077,.29) | radial(8,z,dial) | paint(#ECD584) | material(metal)
orbit=hoop(1.95,1.95,.063) | at(0,0,.29) | paint(#C78A42) | material(metal)
petal=extrude(.26,.65,.056,0,0,.5,.3,.38,.55,0,1,-.38,.55,-.5,.3) | at(.237,.548,.305) | rotate(0,0,-23) | radial(8,z,dial) | paint(#217778) | material(glass)
rose=extrude(.39,.91,.08,0,0,.5,.22,0,1,-.5,.22) | at(0,.468,.36) | radial(8,z,dial) | paint(#D99446) | material(metal)
facet=extrude(.18,.8,.019,0,0,1,.21,0,1) | at(.09,.49,.409) | radial(8,z,dial) | paint(#FFE4A0) | material(metal)
plate=profile(.84,.16,.84,.88,1,.93) | rotate(90,0,0) | at(0,0,.41) | paint(#433437) | material(metal)
bezel=ring(.764,.764,.095) | at(0,0,.493) | paint(#F4BA64) | material(metal)
needle=extrude(.22,2.18,.063,0,1,.5,.5,0,0,-.5,.5) | at(0,0,.588) | rotate(0,0,-28) | material(metal) | paint(#6D2432) | spin(18s,z,dial) | carry(tip)
tip=extrude(.16,1.03,.026,0,1,.5,0,-.5,0) | at(.242,.455,.63) | rotate(0,0,-28) | paint(#EF593B) | material(light)
axle=profile(.48,.28,.48,.77,1,.95,.81) | at(0,0,.603) | rotate(90,0,0) | paint(#EDB359) | material(metal) | detail(flute,12)
gem=sphere(.366,.366,.215) | at(0,0,.717) | paint(#04D5C9) | material(glass)
tail=profile(.57,.48,.57,.24,.71,1,.81,.62) | at(0,-1.521,0) | paint(#D59741) | material(metal) | detail(flute,11)
drop=profile(.204,.42,.204,0,.89,1,.6) | at(0,-1.909,0) | paint(#0DB8BA) | material(glass)
stem=profile(.48,.35,.48,.68,.59,1,1,.77) | at(0,1.496,0) | paint(#D69B48) | material(metal) | detail(flute,14)
loop=ring(.652,.652,.125) | at(0,1.874,0) | paint(#EAC175) | material(metal)
flange=extrude(1.19,.96,.175,0,.19,.16,.53,.69,.76,1,1,.88,.62,.75,.49,.83,.5,.65,.29,.45,.22,.52,.21,.3,.04,.14,0) | at(1.83,.455,.012) | mirror(x) | paint(#DE9A43) | material(metal)
wing=extrude(1.02,.715,.193,0,.17,.23,.47,.8,.8,1,1,.79,.51,.54,.35,.21,0) | at(1.817,.481,.024) | mirror(x) | paint(#165063) | material(paint) | detail(scales,5)
fillet=curve(.052,1.32,.241,.15,1.63,.399,.15,2.013,.598,.15,2.223,.754,.15) | mirror(x) | paint(#FFE09A) | material(metal)
stud=cylinder(.32,.23,.32) | rotate(90,0,0) | at(1.39,.214,.18) | mirror(x) | paint(#E8B56B) | material(metal)
jewel=sphere(.209,.209,.139) | at(1.39,.214,.288) | mirror(x) | paint(#26D8D0) | material(glass)
pin=hex(.102,.054,.102) | at(.542,1.195,.221) | rotate(90,0,0) | radial(8,z,dial) | paint(#A65C2F) | material(metal)`,
  },
  lucerna: {
    name: 'Lucerna', label: 'Farol de cristal · PS3', en: 'Glass lantern · PS3',
    brief: 'Un farol de cristal turquesa con ocho nervios de latón y un rubí en el centro.',
    program: `finish(ps3)
bulb=profile(1.34,1.9,1.34,.27,.68,.94,1,.87,.41,.29) | paint(#14A9AC) | material(glass) | detail(scales,6,#9CFAE6)
heart=band(bulb,.38,.425) | paint(#6DFADE) | material(light)
foot=profile(1.32,.56,1.32,.93,1,.65,.56,.77,.94) | at(0,-.96,0) | paint(#BA7738) | material(metal) | detail(flute,20)
leaf=curve(.063,0,-.72,.54,.11,-.29,.686,0,.1,.699,-.13,.53,.534,0,.689,.37) | radial(8,y,bulb) | paint(#E8B959) | material(metal)
cap=profile(.92,.44,.92,1,.94,.79,.53,.64) | at(0,.82,0) | paint(#CE9144) | material(metal) | detail(flute,12)
loop=ring(.56,.118) | at(0,1.304,0) | paint(#E9AA51) | material(metal)
seal=ring(.465,.084) | at(0,-.14,.696) | paint(#E6BE61) | material(metal)
eye=sphere(.397,.397,.209) | at(0,-.14,.69) | paint(#D24634) | material(glass)
spark=sphere(.181,.181,.1) | front(eye) | inset() | paint(#FFA630) | material(light)`,
  },
};
