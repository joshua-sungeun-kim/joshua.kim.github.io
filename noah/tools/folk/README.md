# 그림으로 3D 인물 만들기
목판화 전신 그림(팔을 벌린 자세, 투명 배경)을 TRELLIS.2(MIT)에 넣어 받은 GLB를 게임용으로 바꾼다.

1. `dump.py 이름.glb 이름` 점과 텍스처 꺼내기 (bpy)
2. `fit.py 이름 앞그림.png f`, `fit.py 이름 뒷그림.png b` 그림과 모델의 각도·크기 맞추기
3. `front.py 이름 f`, `front.py 이름 b` 어긋난 곳을 맞추기. `f`는 텍스처 전체의 색도 그림에 맞춘다
4. `low.py 이름 24000 2048` 폴리곤 줄이고 텍스처 굽기 (bpy)
5. `paint.py 이름` 원래 그림을 앞뒤에 입히기 → `이름_final.webp`
6. `rig.py 이름 noah 출력폴더 키(m)` 뼈대와 비중 (bpy, 관절 위치는 `rigs.json`) → `noah/mdl`

필요한 것: bpy, numpy, scipy, numba, scikit-learn, opencv-python-headless
