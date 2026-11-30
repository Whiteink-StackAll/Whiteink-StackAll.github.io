# Kruskal重构树

## 概念

首先根据Kruskal构造**最小生成树**

然后把最小生成树上的边从小到大取出来，构造新节点，形成**二叉树**->这个就叫做Kruskal重构树

#### 举例

一个无向带权图

![](image/1.png)

最小生成树

![](image/2.png)

按边权**从小到大排序**，按以下规则构造二叉树

![](image/3.png)
![](image/4.png)

这个就是**Kruskal重构树**
![](image/5.png)

是一个**二叉树，大根堆**

## 性质

（1）原图中**两个点间所有路径上的边最大权值的最小值** 

= 最小生成树上**两点简单路径的边最大权值** 

= Kruskal 重构树上**两点 LCA 的点权**

-> 可以在$O(logn)$查询该问题

（2）点 $x$ 到其他点的简单路径上的边**最大权值的最小值 $\leq val$** 的所有点 $y$：

都在 Kruskal 重构树上的**某一棵子树内**，且恰好为该子树的**所有叶节点**

子树的**根节点**： $x$ 到根的路径上权值 $\leq val$ 的**最浅**的节点

（3）如果是最小权值最大值，那么做最大生成树即可：权值从大到小排序

## 板子

注意这里的LCA只能用**倍增法**，以方便的解决图不连通问题的情况

```cpp
struct DSU {
    vector<int> fa;
    DSU(int n) : fa(n + 1) {
        iota(fa.begin(), fa.end(), 0);
    }
    int get(int x) {
        while (x != fa[x]) {
            x = fa[x] = fa[fa[x]];
        }
        return x;
    }
    bool merge(int x, int y) { // 设x是y的祖先
        x = get(x), y = get(y);
        if (x == y) return false;
        fa[y] = x;
        return true;
    }
    bool same(int x, int y) {
        return get(x) == get(y);
    }
};

struct Tree {
    using TII = tuple<int, int, int>;
    int n, tot;                          // 重构树节点总数
    priority_queue<TII, vector<TII>, greater<TII>> ver;

    vector<int> val;                     // 节点权值（叶子为0或默认值，内部节点为边权）
    vector<int> lc, rc;                  // 左右儿子（重构树是二叉树）
    vector<vector<int>> adj;             // 邻接表形式的重构树

    Tree(int n) : n(n), tot(n) {
        int max_nodes = 2 * n + 1;       
        val.resize(max_nodes);
        lc.resize(max_nodes);
        rc.resize(max_nodes);
        adj.resize(max_nodes);
    }

    void add(int x, int y, int w) {
        ver.emplace(w, x, y);
    }

    // 构建 Kruskal 重构树，返回根节点编号；若图不连通返回 -1
    int kruskal() {
        DSU dsu(2 * n);   
        int cnt = 0;
        tot = n;          

        while (!ver.empty()) {
            auto [w, x, y] = ver.top();
            ver.pop();
            if (dsu.same(x, y)) continue;

            int u = dsu.get(x);
            int v = dsu.get(y);

            ++tot;
            val[tot] = w;
            lc[tot] = u;
            rc[tot] = v;

            // 建立双向边
            adj[tot].push_back(u);
            adj[u].push_back(tot);
            adj[tot].push_back(v);
            adj[v].push_back(tot);

            dsu.fa[u] = tot;
            dsu.fa[v] = tot;
            dsu.fa[tot] = tot;   

            ++cnt;
        }

        if (cnt < n - 1) return -1;  // 原图不连通，无法建树
        return tot;                  // 根为最后创建的节点
    }
};
struct HLD {
    int n;
    vector<vector<int>> ver, val;
    vector<int> lg, dep;
    HLD(int n) {
        this->n = n;
        ver.resize(n + 1);
        val.resize(n + 1, vector<int>(30));
        lg.resize(n + 1);
        dep.resize(n + 1);
        for (int i = 1; i <= n; i++) { //预处理 log
            lg[i] = lg[i - 1] + (1 << lg[i - 1] == i);
        }
    }
    void add(int x, int y) { // 建立双向边
        ver[x].push_back(y);
        ver[y].push_back(x);
    }
    void dfs(int x, int fa) {
        val[x][0] = fa; // 储存 x 的父节点
        dep[x] = dep[fa] + 1;
        for (int i = 1; i <= lg[dep[x]]; i++) {
            val[x][i] = val[val[x][i - 1]][i - 1];
        }
        for (auto y : ver[x]) {
            if (y == fa) continue;
            dfs(y, x);
        }
    }
    int lca(int x, int y) {
        if (dep[x] < dep[y]) swap(x, y);
        while (dep[x] > dep[y]) {
            x = val[x][lg[dep[x] - dep[y]] - 1];
        }
        if (x == y) return x;
        for (int k = lg[dep[x]] - 1; k >= 0; k--) {
            if (val[x][k] == val[y][k]) continue;
            x = val[x][k];
            y = val[y][k];
        }
        return val[x][0];
    }
    int clac(int x, int y) { // 倍增查询两点间距离
        return dep[x] + dep[y] - 2 * dep[lca(x, y)];
    }
    void work(int root = 1) { // 在此初始化
        dfs(root, 0);
    }
};
```

## 题目积累

### 【模版题】最小瓶颈路

Kruskal+LCA，时间复杂度$O(mlogm+nlogn)$

#### AC代码
```
int n,m,k;
void solve(){
    cin>>n>>m>>k;
    Tree tree(n);
    for(int i=1;i<=m;i++){
        int x,y,d;
        cin>>x>>y>>d;
        tree.add(x,y,d);
    }
    tree.kruskal();
    HLD hld(tree.tot);
    hld.ver=tree.adj;
    hld.work(tree.tot);
    while(k--){
        int a,b;
        cin>>a>>b;
        int pos=hld.lca(a,b);
        int ans=tree.val[pos];
        cout<<ans<<endl;
    }
}
```

## 致谢

[洛谷博客](https://www.luogu.com.cn/article/jsyjaruc)

[OIWiki](https://oi-wiki.org/graph/mst/#kruskal-%E9%87%8D%E6%9E%84%E6%A0%91)