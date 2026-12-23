// Catalogue people, written as skeleton-first text plans. The editor builds
// each one when it is picked. "es" and "en" are what they say in a scene.
export const people={
archer:`trunk #2F4F9E 36x30x22
neck #E3AE84 4x9
head #E3AE84:skin 27x25x25
legs #4A3524 33x10 foot #2E1F16
arms #2F4F9E 35x7.5 down hand #7A4A2A cuff #7A4A2A:leather
armL forward
hair #6B3A22 12 short
eyes #FFF8E9 6 pupil #3C7A4A calm
nose #D79A70 4
mouth #7A3A32 7 smile
belt #5A3A22 5 buckle #D9B24A
skirt #2F4F9E 15x40
collar #D9B24A 4
cape #24386E 40x34
+ gorro #223A70:cloth Y @headTop+0-7+0,31,30 @headTop+0+0-2,27,26 @headTop+5+7-8,14,13 @headTop+8+9-15,3,3
+ pluma #D8412F path @headTop+11-2-1,4 @headTop+17+8-8,5 @headTop+20+19-18,1
+ arco #8A5630:wood path @handL+0+33-9,1.6 @handL+0+21+1,3 @handL+0+0+4,4 @handL+0-21+1,3 @handL+0-33-9,1.6
+ cuerda #EDE6D2:metal path @handL+0+33-9,1 @handL+0-33-9,1
+ carcaj #6E4326:leather path @back+7-14-4,10 @back-6+12-6,12
+ flechas #E8DEC8:wood path @back-6+10-6,8 @back-10+20-8,9
es Doscientos pasos y una manzana. ¿Apuestas?
en Two hundred paces and one apple. Care to bet?`,

bomber:`trunk #E9EDF2 34x38x32 belly #C9D2DC
head #E9EDF2 36x42x38
legs #2D3850 17x14 foot #F08A2C
arms #E9EDF2 27x10 down hand #F08A2C cuff #2D3850
armR carry
belt #2D3850 6 buckle #F7C948
eyes #7BE6F2 9x6 wide
+ visor #17233C ball @face+0+1-6 34,19,14
+ antena #2D3850:metal path @headTop+0-3+0,3 @headTop+0+9-2,2.4
+ punta #F08A2C:light ball @headTop+0+12-2 7,7,7
+ mochila #2D3850 box @back+0+0-5 24,24,12
+ bomba #26282F:metal ball @handR+0+10+4 22,22,22
+ mecha #D9C49A:wood path @handR+0+19+4,3 @handR+4+25+4,2
+ chispa #FFC23C:light ball @handR+5+27+4 6,6,6
es Tranquilo, la mecha es larga. Creo.
en Relax, the fuse is long. I think.`,

guard:`trunk #4A5568 40x36x26
neck #C98F6A 4x10
head #C98F6A:skin 26x25x25
legs #2C3442 32x12 foot #23262E:metal
arms #4A5568 36x9 down hand #2F3642 cuff #8A94A3:metal
armR forward
eyes #FFF6E4 5 pupil #6A4A2A angry
nose #BC8060 5
mouth #6A3028 7 frown
beard #3A2A22 8
belt #6B4326 6 buckle #C9A23C
pads #8A94A3:metal 17
skirt #A63232 24x38
+ casco #8A94A3:metal Y @headTop+0-14-2,30,29 @headTop+0-7-1,30,30 @headTop+0+0-1,23,23 @headTop+0+4-1,8,8
+ ala #6C7685:metal Y @headTop+0-10+0,36,38 @headTop+0-7+0,32,33
+ penacho #B52A2A:fur path @headTop+0+3+9,5 @headTop+0+12+0,9 @headTop+0+7-14,9 @headTop+0-8-20,3
+ escudo #A63232:metal ball @handL+7+2+1 9,36,30
+ umbo #D9B24A:metal ball @handL+12+2+1 6,11,11
+ lanza #7A5230:wood path @handR+0-44+0,3 @handR+0+62+0,3
+ hoja #C9D2DC:metal Y @handR+0+58+0,3,3 @handR+0+66+0,9,3 @handR+0+82+0,1,1
es Alto. ¿Contraseña?
en Halt. Password?`,

hero:`trunk #B3322E 36x32x24
neck #E8B48C 4x9
head #E8B48C:skin 28x26x26
legs #2B4C9B 32x11 foot #4A2E1E
arms #F0E2C8 34x8 down hand #5A3A26 cuff #5A3A26:leather
armR forward
hair #3A2620 13 spiky
eyes #FFF8E9 6.5 pupil #2F7FB0 calm
nose #DB9F76 3.5
mouth #7A3630 7 smile
belt #4A2E1E 6 buckle #D9B24A
skirt #B3322E 13x42
collar #D9B24A 4
cape #22386F 54x40
pads #D9B24A:metal 12
+ gema #45D6D0:light ball @chest+0+5+0 7,8,4
+ filo #DCE4EA:metal path @handR+0+4+2,6 @handR+0+44+2,5 @handR+0+56+2,1
+ guarda #D9B24A:metal box @handR+0+6+2 20,4,5
+ pomo #45D6D0:metal ball @handR+0-6+2 6,6,6
es Me han dicho que aquí hacía falta alguien con espada.
en I heard you needed someone with a sword.`,

knight:`trunk #AEB9C6:metal 42x36x27
neck #7C8794:metal 4x13
head #AEB9C6:metal 28x26x28
legs #7C8794:metal 34x13 foot #5B6573:metal
arms #AEB9C6:metal 37x10 down hand #5B6573 cuff #D9B24A:metal
armR up
belt #5A3A26 6 buckle #D9B24A
pads #C8D2DC:metal 20
skirt #B52F2F 24x40
cape #8E2430 64x44
+ rendija #11151D ball @face+0+2-4 22,5,10
+ morro #C8D2DC:metal Y @face+0-13-4,6,5 @face+0-4+0,14,9 @face+0+1-3,16,7
+ cresta #D9B24A:metal ribbonyz @headTop+0-7+12,5,3 @headTop+0+4+1,9,3 @headTop+0-4-12,5,3
+ pluma #D8412F:fur path @headTop+0+3-6,5 @headTop+0+15-14,9 @headTop+0+6-27,8 @headTop+0-10-30,2
+ filo #E2E9EE:metal path @handR+0+4+0,7 @handR+0+48+0,6 @handR+0+62+0,1
+ guarda #D9B24A:metal box @handR+0+7+0 22,4,5
+ escudo #B52F2F:metal ball @handL+8+4+2 8,42,32
+ cruz #EDE6D2:metal ball @handL+12+4+2 3,30,7
+ cruz2 #EDE6D2:metal ball @handL+12+8+2 3,7,22
es Mi armadura pesa treinta kilos. Mi honor, algo más.
en My armour weighs thirty kilos. My honour, a bit more.`,

mage:`trunk #5B3A9E 38x28x24
neck #D9A986 4x8
head #D9A986:skin 26x24x25
legs #3A2668 24x10 foot #2A1B44
arms #5B3A9E 35x8 down hand #D9A986 cuff #8D63D8
armR forward
beard #E8E4EE 26
eyes #FFF8E9 5.5 pupil #7A3FD0 wide
nose #CB946F 6
skirt #5B3A9E 34x54
belt #D9B24A 4 buckle #6FE0E8
collar #8D63D8 5
hair #E8E4EE 20 long
+ ala #46298A:cloth Y @headTop+0-9+0,48,46 @headTop+0-6+0,46,44
+ cono #46298A:cloth Y @headTop+0-7+0,30,29 @headTop+1+8-2,20,20 @headTop+4+22-6,12,12 @headTop+11+32-14,4,4
+ cinta #D9B24A Y @headTop+0-5+0,30.5,29.5 @headTop+0-1+0,27.5,27
+ astro #F6D652:light ball @headTop+12+33-15 6,6,6
+ baston #7A5230:wood path @handR+0-48+0,3 @handR+0+0+1,4 @handR+0+38+0,4 @handR+5+49+0,3 @handR+0+56+0,2
+ orbe #6FE0E8:light ball @handR-2+48+1 11,11,11
es He leído tu futuro. Sale una puerta y mucho polvo.
en I read your future. There is a door in it, and a lot of dust.`,

merchant:`trunk #C8772E 36x42x34
head #E0A67E:skin 27x29x27
legs #5A3E2A 22x12 foot #33231A
arms #F0E0C0 31x9 out hand #E0A67E cuff #C8772E
hair #3A251B 10 short
eyes #FFF8E9 5 pupil #4A2E1A happy
nose #D4916A 7
mouth #7A3028 9 smile
belt #7A4A28 7 buckle #E8C557
collar #A8342C 6
marks #8E4A18 stripes
+ delantal #F0E0C0:cloth Y @hip+0-6+13,26,8 @hip+0+8+13,28,12 @hip+0+22+10,22,14
+ bigote* #3A251B:fur path @face+1-5+1,5 @face+7-6-1,5 @face+13-1-4,1.5
+ ala #7A3F22:cloth Y @headTop+0-7+0,46,44 @headTop+0-4+0,44,42
+ copa #7A3F22:cloth Y @headTop+0-6+0,29,28 @headTop+0+5+0,27,26 @headTop+0+8+0,18,17
+ cinta #E8C557 Y @headTop+0-4+0,30,29 @headTop+0-1+0,29.4,28.4
+ fardo #8A5A34:leather ball @back+0+6-12 48,46,32
+ manta* #A8342C:cloth path @back+0+32-12,13 @back+22+32-12,13 @back+26+32-12,9
+ olla #A8B0B8:metal Y @back+27-8-12,13,13 @back+27+4-12,15,15
+ farol #F7C65A:light ball @back-29+0-12 10,12,10
es Compro barato, vendo con cariño.
en I buy cheap and sell with love.`,

'old-sage':`trunk #6E7F68 34x28x25
neck #D7A684 4x8
head #D7A684:skin 27x24x25
legs #4C5A48 21x9 foot #6E4A2C
arms #6E7F68 32x8 down hand #D7A684 cuff #C9B27A
armR forward
beard #F1EEE6 36
hair #F1EEE6 12 short
eyes #FFF8E9 4.5 pupil #4A6A7A sleepy
nose #CB9370 7
skirt #6E7F68 28x48
belt #A8763E 4
collar #C9B27A 6
cape #4C5A48 50x40
+ ceja* #F1EEE6:fur path @face+2+9-1,3.4 @face+9+10-4,4 @face+15+6-8,1.2
+ baston #7A5230:wood path @handR+0-42+0,3 @handR+1-10+1,4 @handR+0+30+0,4 @handR-6+42+0,4 @handR+2+50+0,4 @handR+7+42+0,2
+ hoja #7FB04A:leaf ball @handR+9+42+0 9,4,6
+ hoja2 #7FB04A:leaf ball @handR-1+52+1 9,4,6
+ calabaza #C98A3C:wood Y @hip+16-3+6,9,9 @hip+16+3+6,5,5 @hip+16+8+6,7,7
es La respuesta es sí. ¿Cuál era la pregunta?
en The answer is yes. What was the question?`,

starlight_princess:`trunk #E86FA6 32x24x19
neck #F2C6A4 4x7
head #F2C6A4:skin 30x27x27
legs #F6E7F0 28x8 foot #E8C557
arms #F2C6A4:skin 32x6.5 down hand #FFFFFF cuff #FFFFFF
armR up
hair #F0CB5A 46 long
eyes #FFFFFF 8 pupil #3B8FC9 wide
nose #E6AE8A 2.5
mouth #C0485E 6 smile
skirt #E86FA6 38x64
belt #E8C557 4 buckle #7BE6F2
pads #FFD3E6 13
+ volante #FFD3E6:cloth Y @hip+0-36+0,69,66 @hip+0-31+0,66,63 @hip+0-27+0,58,56
+ sobre #C94C86:cloth Y @hip+0-14+0,52,48 @hip+0-4+0,40,36 @hip+0+8+0,26,22
+ tiara #E8C557:metal Y @headTop+0-7+2,26,25 @headTop+0-3+2,27,26
+ punta #E8C557:metal Y @headTop+0-5+13,11,3 @headTop+0+1+14,6,3 @headTop+0+7+14,1,1
+ gema #7BE6F2:light ball @headTop+0-1+16 4,5,3
+ vara #E8C557:metal path @handR+0-10+0,2.4 @handR+0+22+0,2.4
+ estrella #FFE27A:light ball @handR+0+28+0 13,13,6
+ punta1 #FFE27A:light Y @handR+0+26+0,7,4 @handR+0+38+0,1,1
+ brazo1 #FFE27A:light path @handR-9+31+0,1 @handR+0+27+0,6 @handR+9+31+0,1
+ brazo2 #FFE27A:light path @handR-6+18+0,1 @handR+0+27+0,6 @handR+6+18+0,1
es Las estrellas no se piden. Se saludan.
en You do not wish on stars. You say hello to them.`,

star_ranger:`trunk #1F8F8A 38x33x25
neck #17233C 4x10
head #E8B48C:skin 28x26x26
legs #22408F 33x12 foot #F0B53C
arms #1F8F8A 36x9 down hand #F0B53C cuff #F2F4F6
armR forward
belt #F2F4F6 6 buckle #F0702C
pads #F2F4F6:metal 17
nose #DB9F76 4
mouth #7A3630 7 smile
eyes #FFF8E9 6 pupil #2F7F5A angry
+ casco #1F8F8A:metal Y @head+0-6-5,33,24 @head+0+4-4,35,31 @head+0+13-2,31,31 @head+0+20-3,16,18
+ banda #F2F4F6:metal ribbonyz @head+0+15+11,7,3 @head+0+22-2,9,3 @head+0+10-19,8,3
+ visor #F0702C:glass ball @head+0+11+9 27,8,15
+ oreja* #F0B53C:metal ball @head+17+2-3 6,11,11
+ mochila #F2F4F6:metal box @back+0-2-5 24,28,11
+ tobera* #F0702C:metal Y @back+7-24-6,10,10 @back+7-14-6,6,6
+ arma #2A3348:metal box @handR+0+3+9 6,9,22
+ boca #7BE6F2:light ball @handR+0+4+21 6,6,6
es Aquí patrulla siete. Todo tranquilo, o eso parece.
en Patrol seven here. All quiet, or so it seems.`,

villager:`trunk #E9DDBE 36x36x27
neck #D99E74 3x11
head #D99E74:skin 27x26x26
legs #8A5E38 29x11 foot #4A3020
arms #E9DDBE 34x8.5 down hand #D99E74
armL carry
hair #8A3F20 13 short
eyes #FFF8E9 5.5 pupil #4A6A2A happy
nose #CC8A62 6
mouth #7A3028 9 smile
belt #5A3A24 5 buckle #C9CED4
collar #C8372C 5
+ chaleco #3F8F4C:cloth Y @hip+0+7+0,37,28 @hip+0+18+0,38,29 @hip+0+29+0,34,26 @hip+0+33+0,28,21
+ pechera #E9DDBE:cloth Y @hip+0+9+9,8,12 @hip+0+20+10,10,12 @hip+0+33+8,13,9
+ ala #D9B460:wood Y @headTop+0-7+0,50,48 @headTop+0-4+1,48,46
+ copa #D9B460:wood Y @headTop+0-6+0,28,27 @headTop+0+4+0,24,23 @headTop+0+7+0,15,14
+ cinta #A8342C Y @headTop+0-5+0,29.5,28.5 @headTop+0-1+0,28,27
+ paja #E8C557 path @face+5-8+1,1.4 @face+14-10+7,1
+ cesta #9A6A3A:wood Y @handL-2-9+5,16,14 @handL-2-1+5,23,19
+ manzana #C8372C ball @handL-6+1+7 9,9,9
+ manzana2 #D9A02C ball @handL+3+2+4 9,9,9
+ manzana3 #7FB04A ball @handL-2+4+2 8,8,8
es La cosecha viene buena. Las cabras, regular.
en The harvest looks good. The goats, not so much.`,

archer_cm:`trunk #2E5B3A 42x31x23
neck #C98F6A 4x10
head #C98F6A:skin 24x22x23
legs #5A3E28 42x10 foot #3A261A
arms #2E5B3A 41x8 down hand #3A261A cuff #7A5230:leather
armR forward
eyes #FFF6E4 4.5 pupil #4A7A3A angry
nose #B97C58 4
beard #4A2E1E 6
belt #3A261A 5 buckle #B9C0C8
skirt #2E5B3A 18x40
cape #1F3F29 74x46
pads #7A5230:leather 13
+ capucha #1F3F29:cloth Y @head+0-15-2,30,25 @head+0-4-4,29,24 @head+0+8-3,28,27 @head+0+15-5,20,20 @head+0+17-12,5,5
+ arco #6B4326:wood path @handR+0+44-10,1.6 @handR+0+27+2,3 @handR+0+0+4,4 @handR+0-27+2,3 @handR+0-44-10,1.6
+ cuerda #EDE6D2:metal path @handR+0+44-10,1 @handR+0-44-10,1
+ carcaj #6E4326:leather path @back+7-18-4,10 @back-7+12-6,12
+ flechas #C9443B:wood path @back-7+10-6,8 @back-11+21-8,9
es Si me ves, es porque quiero.
en If you can see me, I let you.`,

swordsman_cm:`trunk #A62E2E 42x33x24
neck #D9A27A 5x9
head #D9A27A:skin 23x22x23
legs #22315A 41x13 foot #2A2320
arms #A62E2E 40x9 down hand #D9A27A cuff #22315A
armR forward
hair #1E1A1C 20 ponytail
eyes #FFF6E4 4.5 pupil #3A2A22 angry
nose #C98F68 4
mouth #6A3028 6 frown
belt #22315A 7
skirt #22315A 26x42
pads #2A2F3C:metal 16
+ solapa* #EDE3CE:cloth path @chest+9+13-7,4 @chest+3+4-2,4 @chest-2-8+0,4
+ cinta #EDE3CE Y @head+0+4+0,23.5,23.5 @head+0+7+0,23,23
+ vaina #2A2320:wood path @hip+16+2+16,4 @hip+22-10-20,4
+ filo #E6EDF2:metal path @handR+0+5+2,4 @handR+0+40+4,4 @handR+0+66-2,1
+ guarda #D9B24A:metal ball @handR+0+6+2 9,3,9
+ mango #2A2320:wood path @handR+0-10+2,3.4 @handR+0+5+2,3.4
es Un solo corte. Luego, el té.
en One cut. Then, tea.`,

knight_horse:`stance four
trunk #6B4630 30x26x66
neck #6B4630 36x16
head #6B4630 20x15x26 snout 17x12 #4A2F20
legs #5A3A28 46x8.5 foot #26201C
ears #6B4630 8x5 point
tail #2A1E18:fur 40x9 down
eyes #1B1720 4
nose #2A1A14 3
+ crin #2A1E18:fur path @headTop+0+4+2,7 @headTop+0-4-14,10 @headTop+0-22-22,11 @headTop+0-36-26,7
+ manta #A62E3A:cloth Y @back+0-24-4,31,34 @back+0-6-4,31,36 @back+0+1-4,20,32
+ silla #4A2A1A:leather Y @back+0-1-4,18,26 @back+0+5-4,14,22
+ pecho #AEB9C6:metal Y @back+0+5-4,19,16 @back+0+22-4,26,19 @back+0+34-4,14,12
+ pierna* #7C8794:metal path @back+7+5-2,11 @back+16-10+4,9 @back+17-30+1,7
+ bota* #4A5563:metal ball @back+17-31+5 8,7,15
+ yelmo #C8D2DC:metal Y @back+0+33-4,13,14 @back+0+42-3,18,20 @back+0+51-4,14,16 @back+0+54-4,5,6
+ rendija #11151D ball @back+0+43+4 15,3.4,6
+ penacho #D8412F:fur path @back+0+53-6,5 @back+0+62-12,8 @back+0+54-23,7 @back+0+42-25,2
+ hombro* #D9B24A:metal ball @back+14+30-4 13,11,14
+ brazo* #AEB9C6:metal path @back+13+28-4,8 @back+20+16-1,7 @back+16+10+10,6
+ lanza #EDE3CE:wood path @back-19+0-30,4 @back-17+12+12,5 @back-14+30+66,2
+ punta #C8D2DC:metal ball @back-14+30+67 4,4,9
+ rodela #A62E3A:metal ball @back+22+14+10 7,24,21
es ¡Paso! El caballo no frena. Yo tampoco.
en Make way! The horse does not brake. Neither do I.`,

psx_slim_guard_cm:`trunk #2F3B52 46x32x20
neck #C99A78 6x9
head #C99A78:skin 22x20x21
legs #232B3C 52x11 foot #15181F
arms #2F3B52 44x8 down hand #15181F cuff #8A94A3
armR forward
hair #7A7F88 10 short
eyes #FFF6E4 4 pupil #38506A sleepy
nose #BB8A68 3.5
mouth #6A3A34 5
belt #15181F 6 buckle #C9CED4
collar #15181F 5
+ chaleco #3E4C68:leather Y @hip+0+12+0,33,22 @hip+0+26+0,34.5,23 @hip+0+40+0,31,20
+ bolsillo* #2A3448:leather box @chest+7-6+1 9,9,4
+ placa #C9CED4:metal ball @chest+8+5+1 6,7,3
+ gorra #232B3C:cloth Y @headTop+0-7-1,22,23 @headTop+0-1-1,25,25 @headTop+0+2-1,20,20
+ visera #15181F:leather ball @headTop+0-7+9 20,3,12
+ linterna #15181F:metal Z @handR+0+2-7,4,4 @handR+0+2+12,4.4,4.4 @handR+0+2+18,8,8
+ luz #FFF2B0:light ball @handR+0+2+18 7,7,2
es Turno de noche. He oído algo en el pasillo siete.
en Night shift. I heard something in corridor seven.`,

psx_guard_v2_cm:`trunk #3D5A80 44x36x24
neck #D3A07C 4x10
head #D3A07C:skin 23x22x23
legs #C9C2B0 44x12 foot #5A3A26
arms #D8DDE2 42x9 down hand #5A3A26 cuff #A9B4C0:metal
armR forward
eyes #FFF6E4 4.5 pupil #3E6A9A calm
nose #C5906C 4
mouth #6A3A34 6
belt #5A3A26 6 buckle #D9B24A
skirt #3D5A80 24x42
pads #A9B4C0:metal 18
+ sol #E8C557:metal ball @chest+0+2+0 13,13,3
+ casco #A9B4C0:metal Y @headTop+0-16-3,25,23 @headTop+0-8-2,26.5,26 @headTop+0+0-1,20,20 @headTop+0+5-1,5,5
+ nasal #8793A1:metal box @face+0+6+1 3,12,3
+ ala* #D9B24A:metal ribbon @headTop+12-6-2,7,2 @headTop+17+5-4,8,2 @headTop+18+16-8,2,1
+ hacha #6B4326:wood path @handR+0-50+0,3 @handR+0+58+0,3
+ filo #C9D2DC:metal ribbonyz @handR+0+44+3,16,3 @handR+0+44+9,20,3 @handR+0+44+15,24,1.4
+ pico #C9D2DC:metal Y @handR+0+56+0,4,4 @handR+0+72+0,1,1
+ escudo #3D5A80:metal Y @handL+7-24+2,5,8 @handL+8-8+2,6,28 @handL+8+16+2,6,32 @handL+7+24+2,5,24
+ rayo #E8C557:metal ball @handL+11+4+2 4,14,14
es Las puertas se cierran al anochecer. Sin excepciones.
en The gates close at dusk. No exceptions.`,

psx_hero_v2_cm:`trunk #8E2F3E 44x31x20
neck #DDA682 6x9
head #DDA682:skin 22x20x21
legs #39476A 52x11 foot #2A2320
arms #DDA682:skin 43x7.5 down hand #2A2320 cuff #2A2320:leather
armR forward
hair #2E2430 18 spiky
eyes #FFFFFF 5 pupil #C9762A angry
nose #CF966F 3
mouth #7A3A34 5
belt #2A2320 6 buckle #C9CED4
collar #E3D9C4 7
pads #59636F:metal 13
cape #E3D9C4 66x36
+ correa #2A2320:leather path @chest+11+16-7,4 @chest+0-2+1,4 @chest-11-20-2,4
+ filo #C9D6E0:metal path @handR-1+6-2,8 @handR-5+34-12,9 @handR-10+66-24,8 @handR-12+78-28,1
+ canal #7BE6F2:light path @handR-2.6+12-1,2 @handR-9+60-19,2
+ guarda #59636F:metal box @handR-1+7-2 18,5,6
+ mango #2A2320:wood path @handR+1-12+4,3.4 @handR-1+7-2,3.4
es No busco problemas. Ellos sí me buscan a mí.
en I do not look for trouble. It has my address.`,

psx_black_mage_cm:`trunk #2B2440 42x28x22
neck #2B2440 6x9
head #E9E2D0 24x20x22
legs #1E1830 34x9 foot #15101F
arms #2B2440 44x8 out hand #C9B79A cuff #7A2E4A
armR forward
eyes #1A1420 7 pupil #F2B43C
skirt #2B2440 42x60
belt #7A2E4A 5 buckle #F2B43C
cape #1E1830 78x58
+ pico #E9E2D0 path @face+0-1-4,9 @face+0-4+6,7 @face+0-11+15,2
+ capucha #2B2440:cloth Y @head+0-16-3,28,26 @head+0-2-5,27,24 @head+0+10-3,26,26 @head+0+17-5,17,18 @head+0+20-14,4,5
+ plumas* #15101F:fur ribbon @back+8+8+7,10,4 @back+18+14+4,12,4 @back+27+20+0,3,2
+ libro #7A2E4A:leather box @handL-3+15+8 22,28,5 0,0,-12
+ hojas #EFE6CF:paper box @handL-3+15+11 18,24,3 0,0,-12
+ llama #C76BFF:light Y @handR+0+3+2,8,8 @handR+0+10+2,11,11 @handR+1+24+2,1.4,1.4
es El cuervo no trae mala suerte. Solo la anuncia.
en The raven does not bring bad luck. It announces it.`,

psx_mecha_unit_cm:`trunk #5E6B7A:metal 44x46x34
head #48535F:metal 18x24x24
legs #48535F:metal 46x15 foot #2C343D:metal
arms #5E6B7A:metal 46x13 down hand #2C343D:metal cuff #E0A02C:metal
armR forward
+ visor #FF6A3C:light ball @face+0+1-2 17,4.5,6
+ antena* #E0A02C:metal path @headTop+8-3-4,3 @headTop+14+16-10,1.4
+ pecho #E0A02C:metal Y @hip+0+22+11,20,14 @hip+0+38+9,38,18
+ rejilla #22282F:metal box @hip+0+12+14 18,8,8
+ nucleo #7BE6F2:light ball @hip+0+30+18 9,9,5
+ hombro* #E0A02C:metal Y @chest+27-2-15,20,24 @chest+28+12-15,24,28 @chest+27+20-15,16,20
+ rodilla* #E0A02C:metal ball @hip+11-20+8 13,14,9
+ mochila #2C343D:metal box @back+0-2-7 34,30,14
+ tubo* #48535F:metal Y @back+12+8-12,9,9 @back+12+28-14,9,9
+ canon #2C343D:metal Z @handR+0+2-4,14,14 @handR+0+2+18,12,12 @handR+0+2+40,9,9
+ boca #FF6A3C:light ball @handR+0+2+40 6,6,3
es Unidad en línea. Objetivo: regar las plantas.
en Unit online. Objective: water the plants.`,

psx_dragoon:`trunk #2E4A9E:metal 46x34x23
neck #1E2C5E 6x10
head #D9A884:skin 22x20x21
legs #1E2C5E:metal 54x11 foot #C9A23C:metal
arms #2E4A9E:metal 45x8.5 down hand #1E2C5E cuff #C9A23C:metal
armR forward
tail #1E2C5E:metal 58x8 down tip #C9A23C
belt #C9A23C 5 buckle #E4553C
skirt #1E2C5E 24x40
pads #C9A23C:metal 17
nose #CB9872 3.5
mouth #6A3A34 5 frown
+ yelmo #2E4A9E:metal Y @head+0-6-5,23,16 @head+0+2-3,25,23 @head+0+9-2,23,23 @head+0+15-4,13,15
+ morro #2E4A9E:metal Z @head+0+5+6,20,8 @head+0+4+15,14,6 @head+0+1+23,5,3
+ ojo* #FFC23C:light ball @head+7.5+7+10 5,3,5
+ cuerno* #C9A23C:metal path @head+9+11-5,6 @head+15+19-16,5 @head+15+24-32,1.4
+ aleta* #E4553C ribbon @back+10-4-2,12,3 @back+30+18-10,20,3 @back+46+30-18,3,2
+ lanza #8A94A3:metal path @handR+0-52+0,3.4 @handR+0+70+0,3.4
+ punta #E4553C:metal Y @handR+0+62+0,4,4 @handR+0+72+0,11,4 @handR+0+100+0,1,1
+ gavilan #C9A23C:metal path @handR-13+70+0,1.4 @handR+0+61+0,5 @handR+13+70+0,1.4
es Salto alto. Aterrizar es la parte difícil.
en I jump high. Landing is the hard part.`,

psx_revenant:`trunk #4C5A50 44x30x18
neck #9AA98C 7x7
head #A9B89A 23x20x21
legs #38423C 50x9 foot #2A2A26
arms #9AA98C 46x7 forward hand #9AA98C
armL down
hair #4A4038 20 long
eyes #D8F07A 5 sad
nose #2A2A26 3
mouth #2A1A1A 9 open
belt #2E2A24 5
skirt #38423C 30x38
+ jiron #5E6E62:cloth Y @hip-6-30+8,3,2 @hip-5-12+9,10,4 @hip-4+6+8,14,6
+ hombrera #6E5A44:metal ball @chest+17+12-10 17,13,17
+ pua #B9A98A Y @chest+20+17-10,5,5 @chest+25+30-11,1,1
+ costilla #C9CFB6 path @chest-9+0-2,3 @chest-2-1+1,3 @chest+3-3+0,2
+ costilla2 #C9CFB6 path @chest-9-7-1,3 @chest-2-8+1,3 @chest+3-10+0,2
+ venda #C9BFA0:cloth path @handL-1+16-2,9.5 @handL+0+4+0,9
+ grillete #6C7685:metal Y @handR+0-3+0,12,12 @handR+0+3+0,12,12
+ cadena #6C7685:metal path @handR+0-4+0,3 @handR+1-14+1,3 @handR+0-26+0,3
es He vuelto. Se me olvidaron las llaves.
en I came back. I forgot my keys.`,

psx_warrior:`trunk #C98F64:skin 46x40x26
neck #C98F64 5x13
head #C98F64:skin 23x22x23
legs #6B4A32 46x13 foot #3A2A20
arms #C98F64:skin 44x10.5 down hand #C98F64 cuff #5A3A26:leather
armR forward
hair #B9471F 26 long
beard #B9471F 15
eyes #FFF6E4 4.5 pupil #3F7F6A angry
nose #BB7F56 5
belt #3A2A20 8 buckle #C9A23C
skirt #7A5A3C:fur 26x44
+ correa #5A3A26:leather path @chest+14+15-6,5 @chest+0-2+1,5 @chest-14-22-2,5
+ piel #8A7A66:fur Y @back+0+0+8,46,28 @back+0+8+9,50,30 @back+0+15+10,34,24
+ cinta #3F7F6A Y @head+0+4+0,22.6,23.6 @head+0+7+0,22.4,23.2
+ mango #6B4326:wood path @handR+0-30+0,3.6 @handR+0+44+0,3.6
+ hoja #B9C2CC:metal ribbon @handR+3+36+0,18,4 @handR+11+36+0,26,3 @handR+20+36+0,34,1.4
+ hoja2 #B9C2CC:metal ribbon @handR-3+36+0,18,4 @handR-11+36+0,26,3 @handR-20+36+0,34,1.4
es ¡Por el norte! ¿Hay algo de comer?
en For the north! Is there anything to eat?`,

n64_simple_villager_cm:`trunk #C98A3C 30x34x26
head #E8B48C:skin 36x36x35
legs #3E5F8A 17x12 foot #6B4326
arms #F0E6D2 26x9 down hand #E8B48C
armR hips
hair #6B3A22 14 short
eyes #FFFFFF 9 pupil #4A2E1A happy
nose #DB9F76 6
mouth #7A3630 11 smile
belt #6B4326 5 buckle #E8C557
collar #C8372C 7
+ peto #3E5F8A:cloth Y @hip+0+4+5,26,18 @hip+0+17+5,23,20 @hip+0+22+5,19,19
+ tirante* #3E5F8A:cloth path @hip+8+20+13,5 @hip+10+29+4,5 @hip+8+26-9,5
+ boton* #E8C557:metal ball @hip+7+19+15 4,4,3
+ rama #5FA04E:cloth path @face+4-11+1,1.4 @face+14-13+8,1.2
+ hojita #7FB04A:cloth ball @face+16-13+9 6,3,4
es ¡Buenos días! Aquí siempre son buenos.
en Good morning! They always are, around here.`,

n64_skull_knight_cm:`trunk #2B2A38:metal 32x36x26
head #EDE6D2 34x34x33
legs #EDE6D2 20x9 foot #2B2A38:metal
arms #EDE6D2 29x8 down hand #EDE6D2 cuff #2B2A38:metal
armR forward
eyes #17121C 12 pupil #FF7A3C
nose #17121C 5
mouth #17121C 16 open
belt #7A2E3A 5 buckle #C9A23C
cape #7A2E3A 44x46
pads #4A4860:metal 18
skirt #2B2A38 14x40
+ yelmo #4A4860:metal Y @headTop+0-9-3,38,35 @headTop+0-3-2,35,34 @headTop+0+3-2,18,18
+ cuerno* #C9A23C path @headTop+15-7-2,9 @headTop+27+0-3,8 @headTop+31+15-2,1.4
+ pincho* #C9CED4 Y @chest+18+15-13,6,6 @chest+22+26-14,1,1
+ costilla* #EDE6D2:paper path @chest+1+2+1,3 @chest+9+3-2,3 @chest+13+4-9,2
+ costilla2* #EDE6D2:paper path @chest+1-5+1,3 @chest+8-4-1,3 @chest+13-2-9,2
+ filo #B9C2CC:metal path @handR+0+4+0,10 @handR+0+34+0,11 @handR+0+52+0,1.4
+ guarda #C9A23C:metal box @handR+0+6+0 22,5,6
es No tengo estómago para esto. Ni para nada.
en I do not have the stomach for this. Or for anything.`,

n64_elf_hero_cm:`trunk #C9692C 32x32x23
neck #F0C8A0 3x8
head #F0C8A0:skin 32x31x31
legs #F0E6D2 22x9 foot #7A3F22
arms #F0E6D2 28x7.5 down hand #F0C8A0 cuff #7A3F22:leather
armR forward
armL carry
ears #F0C8A0 20x9 long
hair #DCE6EA 30 ponytail
eyes #FFFFFF 9 pupil #3A9A6A wide
nose #E3B086 3
mouth #A04A40 7 smile
belt #7A3F22 5 buckle #7BE6C0
skirt #C9692C 14x42
collar #7A3F22 5
cape #8E3A22 42x40
+ corona* #7A5230:wood path @headTop+9-3+3,3.4 @headTop+16+7+0,3 @headTop+21+17+3,1.2
+ rama* #7A5230:wood path @headTop+15+6+0,2.6 @headTop+11+14+3,1.2
+ hojas* #E8A22C:cloth ball @headTop+11-1+6 8,5,7
+ lanza #7A5230:wood path @handR+0-36+0,3 @handR+0+46+0,3
+ farol #FFE27A:light ball @handR+0+53+0 10,12,10
+ jaula #7A3F22:metal Y @handR+0+58+0,11,11 @handR+0+62+0,3,3
+ zorrito #F0E6D2:fur ball @handL-4+7+3 10,9,10
+ orejita #C9692C:fur Y @handL-1+11+3,4,3 @handL+0+16+3,1,1
+ orejita2 #C9692C:fur Y @handL-7+11+3,4,3 @handL-8+16+3,1,1
es El bosque habla. Hoy está de broma.
en The forest talks. Today it is joking.`,

n64_chibi_ninja_cm:`trunk #2E3A6E 27x30x23
head #F0C49A:skin 35x36x34
legs #2E3A6E 15x11 foot #1B2244
arms #2E3A6E 25x8.5 down hand #1B2244 cuff #C9CED4
armR up
armL hips
eyes #FFFFFF 10 pupil #7A3FD0 angry
belt #D8412F 6
+ mascara #2E3A6E:cloth Y @head+0-19+1,20,20 @head+0-13+2,30,30 @head+0-5+1,37,36 @head+0-3+1,36,35
+ capucha #2E3A6E:cloth Y @head+0-10-6,36,28 @head+0+4-5,39,31 @head+0+9-1,38.5,37 @head+0+15-1,30,29 @head+0+19-1,14,14
+ banda #D8412F Y @head+0+7+0,40,38 @head+0+11+0,38.5,36.5
+ placa #C9CED4:metal box @head+0+9+18 16,6,4
+ cinta #D8412F:cloth ribbon @head+3+9-19,6,2 @head+13+3-28,7,2 @head+22-6-34,4,2
+ cinta2 #D8412F:cloth ribbon @head+1+8-19,6,2 @head+5-5-29,7,2 @head+9-17-33,4,2
+ espada #1B2244:wood path @back+15+20-5,5 @back-15-14-5,5
+ guarda #C9A23C:metal ball @back+12+17-5 10,4,9
+ kunai #C9D2DC:metal Y @handR+0+3+0,3,3 @handR+0+8+0,8,3 @handR+0+24+0,1,1
es No me has visto. Repito: no me has visto.
en You did not see me. I repeat: you did not see me.`,
};
