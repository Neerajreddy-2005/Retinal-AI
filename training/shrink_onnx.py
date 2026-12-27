"""Stores the weights as 16-bit numbers and turns them back into 32-bit when the model is loaded, so the file fits on GitHub (limit 100 MB)."""
import sys,numpy as np,onnx
from onnx import numpy_helper as h,helper,TensorProto as T
m=onnx.load(sys.argv[1]); g=m.graph; casts=[]
for t in g.initializer:
    if t.data_type==T.FLOAT:
        a=h.to_array(t)
        if a.size<1000 or np.abs(a).max()>60000: continue
        n=t.name; t.CopyFrom(h.from_array(a.astype(np.float16),n+"_half")); casts.append(helper.make_node("Cast",[n+"_half"],[n],to=T.FLOAT))
nodes=list(g.node); del g.node[:]; g.node.extend(casts+nodes); onnx.checker.check_model(m); onnx.save(m,sys.argv[2]); print(len(casts),"weights stored at half precision")
