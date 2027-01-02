# 그림으로 3D 인물 만들기
목판화 전신 그림(팔을 벌린 자세, 투명 배경)을 TRELLIS.2(MIT)에 넣어 받은 GLB를 게임용으로 바꾼다.

0. `clean.py 그림 src로 갈 그림` 배경 얼룩 지우고 가운데에 두기. 아홉 명의 앞뒤 그림은 `src/`에 있다. `shape.py 앞그림.png 이름 1 [state_id]`가 TRELLIS.2 데모에 보내 `이름.glb`를 받는다(무료 한도로 하루 한 명쯤. 앞 단계만 됐으면 로그의 state_id를 넣어 뒤 단계부터)
1. `dump.py 이름.glb 이름` 점과 텍스처 꺼내기 (bpy)
2. `fit.py 이름 앞그림.png f`, `fit.py 이름 뒷그림.png b` 그림과 모델의 각도·크기 맞추기
3. `front.py 이름 f`, `front.py 이름 b` 어긋난 곳을 맞추기. `f`는 텍스처 전체의 색도 그림에 맞춘다
4. `low.py 이름 24000 2048` 폴리곤 줄이고 텍스처 굽기 (bpy)
5. `paint.py 이름` 원래 그림을 앞뒤에 입히기 → `이름_final.webp`
6. `rig.py 이름 noah 출력폴더 키(m)` 뼈대와 비중 (bpy, 관절 위치는 `rigs.json`) → `noah/mdl`

필요한 것: bpy, numpy, scipy, numba, scikit-learn, opencv-python-headless

미리보기: `view2.py 이름` (bpy) → `이름_sheet.png`. shape.py에는 gradio_client가 필요하다
키(m): noah 1.78, wife 1.625, methu 1.73, lamech 1.73, geret 1.832, nahal 1.832, japheth 1.787, shem 1.612, ham 1.408
상태: 노아 완료. 나머지 여덟 명은 그림까지 됨
