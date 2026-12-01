# Object detection model

Comrade runs object detection in the browser with MediaPipe Tasks Vision. Camera frames stay on this device. They are not uploaded and they are not saved.

| Item | Value |
| --- | --- |
| Model | EfficientDet-Lite0 float16 |
| File | `efficientdet_lite0.tflite` |
| Size | 7,254,339 bytes |
| SHA-256 | `4b59100025bea1235a84c1038879a6cccc9f6c49f5e41144e91e74d99e780993` |
| Source | https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite |
| Runtime | `@mediapipe/tasks-vision` 0.10.21, loaded from `/mediapipe/wasm` in this app |
| Input | 320×320 |
| License | Apache License 2.0. That is the license of MediaPipe Tasks Vision and of the MediaPipe project that publishes this model. The `.tflite` file itself does not contain a license string. |
| Training | COCO, 80 labels. The names below were read from the `labels.txt` block inside this file. |

`npm run fetch-detection-model` downloads the model, checks the SHA-256, and copies the wasm files from the installed package. The first detection requests the model and the wasm files from this app. Those requests are not camera frames. The service worker does not precache the `.tflite` or `.wasm` files, so the first run still needs those files to be reachable from the app.

The detector returns `categoryName` and a pixel bounding box. Comrade does not add labels the model did not return. A box is called left, center, or right from its center in the image. That is not a distance.

Results below a score of 0.5 are dropped. At most 8 results are requested from the model.

## Labels

person, bicycle, car, motorcycle, airplane, bus, train, truck, boat, traffic light, fire hydrant, stop sign, parking meter, bench, bird, cat, dog, horse, sheep, cow, elephant, bear, zebra, giraffe, backpack, umbrella, handbag, tie, suitcase, frisbee, skis, snowboard, sports ball, kite, baseball bat, baseball glove, skateboard, surfboard, tennis racket, bottle, wine glass, cup, fork, knife, spoon, bowl, banana, apple, sandwich, orange, broccoli, carrot, hot dog, pizza, donut, cake, chair, couch, potted plant, bed, dining table, toilet, tv, laptop, mouse, remote, keyboard, cell phone, microwave, oven, toaster, sink, refrigerator, book, clock, vase, scissors, teddy bear, hair drier, toothbrush.
