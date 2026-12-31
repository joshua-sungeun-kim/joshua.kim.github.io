# 출처

## CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)
뼈대, 털, 크기, 텍스처 해상도를 게임에 맞게 고쳐서 사용했습니다.

| 파일 | 원작 | 작가 | 주소 |
|---|---|---|---|
| `b_lion.json` | Lion animation | dinomaster | https://sketchfab.com/3d-models/631fb5815e4848a5b9529d99ebbf7051 |
| `b_bear.json` | Grizzly Bear | freddy1231 | https://sketchfab.com/3d-models/95baabcbc8634f6dace4376767a6024e |
| `b_wolf.json` | Italian White Wolf | sdpm | https://sketchfab.com/3d-models/1de9441cb0744c0d8459ce957b8d0a57 |
| `b_sheep.json` | Sheep | hendrikReyneke | https://sketchfab.com/3d-models/67abff7459f34afca11e3effab62c761 |

## CC0
- Poly Haven (https://polyhaven.com): 하늘, 땅 재질, 나무, 풀, 바위, 옷감과 금속 재질
- 발소리, 물, 쇠, 항아리, 새소리 같은 효과음과 배경 소리(`assets/snd` 가운데 아래 목록에 없는 파일): Kenney, OpenGameArt, Freesound의 CC0 녹음을 모은 [game-sound-effects](https://www.npmjs.com/package/game-sound-effects) 0.2.6에서 골라 사용
- MakeHuman (http://www.makehumancommunity.org): 사람 모델의 바탕(다윗과 골리앗의 머리카락, 옷, 갑옷, 장신구는 직접 제작)

## 생성한 소리
아래 효과음은 ElevenLabs 효과음 모델(eleven_text_to_sound_v3)로 만들어 자르고 크기를 맞춘 것입니다. 실제 동물이나 사람을 녹음한 소리가 아닙니다.

`baa`, `lamb`, `wolfgrowl`, `wolfsnarl`, `wolfyelp`, `howl`, `beargrowl`, `bearroar`, `liongrowl`, `lionroar`, `shout`, `grunt`, `gfall`, `victory`, `cheer`, `shofar`, `block`, `slam`, `swing`, `whirl`, `loose`, `hit`, `pebble`, `ignite`

- 목소리(`assets/snd/voice`): ElevenLabs 음성 합성(eleven_v4). 다윗은 Andre Bono, 골리앗은 게임용으로 직접 설계해 낮고 거칠게 가공한 음성, 이스라엘 병사는 Kang 음성을 썼습니다. 다윗이 맞을 때 내는 소리(`hurt`)도 다윗 음성입니다.
- 배경음악(`assets/mus`): ElevenLabs 음악 모델(eleven_music_v2_5)로 만든 연주곡 7곡

## 모션캡처
`assets/anim/human.json`은 CMU Graphics Lab Motion Capture Database(BVH 변환: Bruce Hahne)의 동작을 골라 게임 뼈대에 맞게 옮긴 것입니다. 자유롭게 쓸 수 있는 자료입니다.

The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

사용한 동작: 35_01, 35_17, 16_45, 17_08, 82_08, 127_24, 90_18, 124_07, 124_01, 02_07, 02_08

## 기타
- three.js 0.187.0, meshoptimizer 디코더 (MIT)
- 성경 본문: 개역한글(1961)
