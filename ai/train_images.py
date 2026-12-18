"""Run python -m ai.train_images shard1.parquet shard2.parquet (requires pyarrow)."""
import sys
import cv2
import numpy as np
from sklearn.ensemble import ExtraTreesClassifier
from sklearn.metrics import balanced_accuracy_score
from ai.image_classifier import features, MODEL


def train(paths):
    import pyarrow.parquet as pq
    rows = []
    for path in paths:
        for batch in pq.ParquetFile(path).iter_batches(batch_size=64):
            for r in batch.to_pylist():
                pic = cv2.imdecode(np.frombuffer(r['image']['bytes'],np.uint8),cv2.IMREAD_COLOR)
                rows.append((features(pic),r['fruit_type'],r['label']))
        print(path,len(rows),flush=True)
    x = np.stack([r[0] for r in rows])
    names, fruit = np.unique([r[1] for r in rows],return_inverse=True)
    y = np.array([r[2] for r in rows])
    print(names,np.bincount(y))
    def fit(a,b):
        return ExtraTreesClassifier(n_estimators=80,min_samples_leaf=3,max_depth=20,random_state=42,n_jobs=2).fit(a,b)
    test = np.isin(names[fruit],['guava','orange'])
    m = fit(x[~test],2*fruit[~test]+y[~test])
    prob = m.predict_proba(x[test])[:,m.classes_%2==1].sum(axis=1)
    print("Held-out guava and orange",test.sum(),balanced_accuracy_score(y[test],prob>=.5),flush=True)
    m = fit(x,2*fruit+y)
    assert np.array_equal(m.classes_,np.arange(2*len(names)))
    roots, left, right, col, threshold, prob = [],[],[],[],[],[]
    for est in m.estimators_:
        t = est.tree_
        offset = len(left)
        roots.append(offset)
        for source,dest in [(t.children_left,left),(t.children_right,right)]:
            dest.extend(np.where(source<0,-1,source+offset))
        col.extend(t.feature)
        threshold.extend(t.threshold)
        prob.extend(t.value[:,0,:])
    MODEL.parent.mkdir(exist_ok=True)
    np.savez_compressed(MODEL,roots=roots,left=left,right=right,col=col,threshold=threshold,prob=np.float32(prob),names=names)


if __name__ == '__main__':
    train(sys.argv[1:])
