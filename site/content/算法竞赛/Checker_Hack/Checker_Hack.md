# Checker_Hack

根据**样例和误差**进行题目的思考，以求通过题目所说的数据。

## Precision Error?!

https://ac.nowcoder.com/acm/contest/133876/G

### 题目大意

![](image/1.png)

### 题解

![](image/2.png)

![](image/3.png)

$ 1-ε \leq \sqrt{1+d^2} \leq 1+ε$
代入$ε=0.01$，得 d 大约要小于 1.7

又需要满足每两个点之间距离 $ \geq ε$

因此，选择1x1正方形，在内以$c > ε$进行紧密排列，肯定可以使点总数$\geq 100$

### AC代码

```cpp
const ld eps=0.0101;
int n;
void solve(){
    cin>>n;
    cout<<2*n<<endl;
    int cnt=0;
    for(int i=0;i<=10&&cnt<n;i++){
        for(int j=0;j<=10&&cnt<n;j++){
            cout<<fixed<<setprecision(10)<<eps*i<<" "<<eps*j<<" "<<0<<endl;
            cnt++;
        }
    }
    cnt=0;
    for(int i=0;i<=10&&cnt<n;i++){
        for(int j=0;j<=10&&cnt<n;j++){
            cout<<fixed<<setprecision(10)<<eps*i<<" "<<eps*j<<" "<<1<<endl;
            cnt++;
        }
    }
}
```


