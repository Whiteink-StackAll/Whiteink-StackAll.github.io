# 线性DP

## Range Flip
https://atcoder.jp/contests/abc466/tasks/abc466_e

> 选区间**做操作**：考虑以下标为**结尾**+次数

### 题目大意
![](image/QQ_1783944973183.png)

### 思路
![](image/QQ_1783945014467.png)

### AC代码
```cpp
int n,k;

void solve(){
    cin>>n>>k;
    vector<i64> a(n+1,0),b(n+1,0);
    for(int i=1;i<=n;i++) cin>>a[i]>>b[i];
    vector<i64> c(n+1,0),s(n+1,0);
    for(int i=1;i<=n;i++) c[i]=b[i]-a[i];
    for(int i=1;i<=n;i++){
        s[i]=s[i-1]+c[i];
    }
    vector<vector<i64>> dp(n+1,vector<i64>(k+1,-1e18));
    for(int i=0;i<=k;i++) dp[0][i]=0;
    for(int i=0;i<=n;i++) dp[i][0]=0;
    //以i结尾，翻转j次的最大贡献
    for(int j=0;j<=k;j++){
        i64 tmp=-1e18;
        for(int i=1;i<=n;i++){
            if(j==0) dp[i][j]=dp[i-1][j];
            else{
                dp[i][j]=dp[i-1][j];
                //前缀最大值是动态的，要求的是(dp[i-1][j-1]-s[i-1])的最大值才对，其中dp[i-1][j-1]是变化的
                tmp=whink_max<i64>(tmp,dp[i-1][j-1]-s[i-1]);
                dp[i][j]=whink_max<i64>(dp[i][j],tmp+s[i]);
            }
        }
    }
    i64 ans=0;
    for(int i=0;i<=k;i++) ans=whink_max<i64>(ans,dp[n][i]);
    i64 sum=0;
    for(int i=1;i<=n;i++) sum+=a[i];
    ans+=sum;
    cout<<ans<<endl;
}

```