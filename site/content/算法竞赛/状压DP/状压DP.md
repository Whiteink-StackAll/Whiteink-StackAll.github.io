# 状压DP

把状态集合转化为**整数**

一般使用二元状态，用n位二进制数表示n个独立二元状态

## 子集遍历

> 在状压 DP 的问题中，有时会希望对于每个掩码，遍历掩码的**所有子掩码**

```cpp
for (int m = 0; m < (1 << n); ++m)
  // 降序遍历 m 的非空子集
  for (int s = m; s; s = (s - 1) & m)
// s 是 m 的一个非空子集
```

时间复杂度O(3^n)

## 题目积累

### 【模版题】互不侵犯

https://loj.ac/p/2153

#### 题目大意

在 $N \times N$ 的棋盘里面放 $K$ 个国王，使他们互不攻击，共有多少种摆放方案。
国王能攻击到它上下左右，以及左上左下右上右下八个方向上附近的各一个格子，共 8 个格子。

#### 思路

[这篇博客很详细了](https://www.luogu.com.cn/article/ywjx68w7)

#### AC代码
```cpp
const int N=2e3;
int n,k,num=0;
i64 cnt[N];//第i个数字二进制包含多少个1
i64 ok[N];//第i个行内不矛盾的状态

i64 dp[10][100][N];//dp[i][j][S]：放了i行，用了第j个国王，第i行的状态是S

void solve(){
    cin>>n>>k;
    //预处理所有状态
    for(int s=0;s<(1<<n);s++){
        int tot=0,s1=s;
        while(s1){
            if(s1&1) tot++;
            s1>>=1;
        }
        cnt[s]=tot;
        //判断左右合法状态
        if((((s<<1)|(s>>1))&s)==0) ok[num++]=s;
    }
    dp[0][0][0]=1;//一个也不放的状态数
    for(int i=1;i<=n;i++){//枚举已经放到了多少行
        for(int l=0;l<num;l++){//枚举第i行的所有可行状态
            int s1=ok[l];
            for(int r=0;r<num;r++){//枚举上一行的状态
                int s2=ok[r];
                //判断上下行状态合不合法
                if((((s2)|(s2>>1)|(s2<<1))&s1)==0){
                    for(int j=cnt[s1];j<=k;j++){//枚举棋子个数
                        dp[i][j][s1]+=dp[i-1][j-cnt[s1]][s2];
                    }
                }
            }
        }
    }
    i64 ans=0;
    //枚举最后一行所有可能的状态
    for(int i=0;i<num;i++){
        ans+=dp[n][k][ok[i]];
    }
    cout<<ans<<endl;
}
```

### 【2026牛客暑期多校3】Not Aqre 2

https://ac.nowcoder.com/acm/contest/133878/F

> 本题两个要点：
（1）矩阵快速幂加速状压DP
（2）将一个位置上的**3个状态**通过优化变成只有0和1**两种状态**

#### 题目大意

有一个$n \times m$的网格，每个格子填$0,1,2$中的一个数，要求**任意两个有公共边的格子**数字不同。
求合法填法数。
本题有$1 \leq n \leq 10$，$1 \leq m \leq 99844353$。

#### 思路

意识到每列数量很小（只有10个数），且初始全空，故每相邻两列之间的转移可推广到每个相邻列

->状压DP的**转移矩阵**可以使用矩阵快速幂快速计算

首先考虑只有一列的情况：第1个数随便选，后面按照规则只能选剩下2个数

->状态数有：$S = 3 \times 2^{n-1}$ ，最多为$768$

-> 矩阵快速幂复杂度为$O(S^3 \times logm)$需要优化

（1）考虑当前列拥有的**形状**：

当$i \geq 3$时，有且只有两种情况：

① $a_i = a_{i-2}$

② $a_i$是不同于$a_{i-1}$和$a_{i-2}$的第三种颜色

->将其转化为二元状态，可直接用数字表示，状态数$2^{n-2}$

对于一个固定的形状，前两个颜色可任选两个不同的颜色，有$3 \times 2 = 6$种

（2）如何求**转移矩阵**？

分别枚举当前列和下一列的$3 \times 2^{n-1}$种情况，设**形状**：当前列$s$，下一列$t$

如果两列可以挨着：$M_{s,t}$加1即可

每个$M_{s,t}$就是从形状s到形状t的具体方案数

最终答案就是对$M_{s,t}$做$(m-1)$次转移，矩阵中的每个数$\times 6$种情况后**求和**

（3）注意$n=1$和$m=1$都需要单独处理

#### AC代码

```cpp
//随便给一个合法的列即可
i64 getnum(i64 x,i64 y){
    if(x==0 && y==1){
        return 2;
    }
    else if(x==0 && y==2){
        return 1;
    }
    else if(x==1 && y==2){
        return 0;
    }
    if(x==1 && y==0){
        return 2;
    }
    else if(x==2 && y==0){
        return 1;
    }
    else if(x==2 && y==1){
        return 0;
    }
    return 0;
}
vector<i64> getcol(int s,int n){
    vector<i64> a(n+1,0);
    a[1]=0,a[2]=1;
    for(int i=3;i<=n;i++){
        //两种可能
        if(s>>(i-3)&1) a[i]=a[i-2];
        else a[i]=getnum(a[i-1],a[i-2]);
    }
    return a;
}
i64 getstate(vector<i64> a){
    int n=a.size()-1;
    i64 s=0;
    for(int i=3;i<=n;i++){
        if(a[i]==a[i-2]) s|=1LL<<(i-3);
    }
    return s;
}
void solve(){
    cin>>n>>m;
    if(m==1){
        i64 ans=3LL*qmi(2LL,n-1LL,mod)%mod;
        cout<<ans<<endl;
        return;
    }
    if(n==1){
        i64 ans=3LL*qmi(2LL,m-1LL,mod)%mod;
        cout<<ans<<endl;
        return;
    }
    int S=1<<(n-2);
    Matrix<i64> mat(S,S);
    //求转移矩阵 a是上一列 b是
    auto dfs=[&](auto self,int p,vector<i64> &a,vector<i64> &b,vector<i64> &row){
        int n=a.size()-1;
        if(p==n+1){
            row[getstate(b)+1]++;
            return;
        }
        for(int c=0;c<=2;c++){
            if(c==a[p]) continue;//不能等于前一列同位置
            if(p>1 && c==b[p-1]) continue;//不能等于当前列上一个
            b[p]=c;
            self(self,p+1,a,b,row);
        }
    };
    for(int i=0;i<S;i++){
        vector<i64> col=getcol(i,n),b(n+1);
        dfs(dfs,1,col,b,mat.matrix[i+1]);
    }
    Matrix<i64> mpow=mat.MatrixQuickPower(mat,m-1LL);
    i64 ans=0;
    for(int i=0;i<S;i++){
        for(int j=0;j<S;j++){
            ans=(ans+6*mpow.matrix[i+1][j+1])%mod;//idx为1和2时 6种情况均等价
        }
    }
    cout<<ans<<endl;
}
```