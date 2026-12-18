# Parameter estimators vs ground truth

Widths are fractions of fs (20 MHz); sweep period error is relative (0.1 = 10 %).

```
                estimator   JNR dB    n   bias  RMSE
                     duty      all  600 -0.008 0.095
                     duty  (0, 10]   77  0.019 0.156
                     duty (10, 20]  154 -0.007 0.093
                     duty (20, 30]  164 -0.029 0.105
                     duty (30, 70]  205 -0.001 0.045
       jammer width (new)      all 2400 -0.033 0.192
       jammer width (new)  (0, 10]  260 -0.370 0.528
       jammer width (new) (10, 20]  535 -0.024 0.098
       jammer width (new) (20, 30]  625 -0.003 0.070
       jammer width (new) (30, 70]  980  0.032 0.087
jammer width (old, total)      all 2400  0.026 0.242
jammer width (old, total)  (0, 10]  260 -0.358 0.498
jammer width (old, total) (10, 20]  535 -0.038 0.231
jammer width (old, total) (20, 30]  625  0.062 0.158
jammer width (old, total) (30, 70]  980  0.140 0.181
      sweep period (rel.)      all  600 -0.046 0.187
      sweep period (rel.)  (0, 10]    7 -0.035 0.077
      sweep period (rel.) (10, 20]   71 -0.060 0.205
      sweep period (rel.) (20, 30]  142 -0.040 0.195
      sweep period (rel.) (30, 70]  380 -0.046 0.181

jammer width (new) per class
                       bias  RMSE
class_name footprint             
barrage    wide      -0.107 0.280
pulse      narrow     0.044 0.071
           wide      -0.132 0.313
spot       narrow     0.018 0.025
sweep      swept     -0.006 0.136
```
