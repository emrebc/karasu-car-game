// Diffuse path tracer for an extruded street map. Coordinates are in metres.
// The direct sun is shadowed by Three.js. RGB contains only indirect light.
// A stores the fraction of unobstructed upper-hemisphere rays, independently.
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <thread>
#include <vector>
using namespace std;
struct V {
  float x,y,z;
  V operator+(V b)const{return {x+b.x,y+b.y,z+b.z};}
  V operator*(V b)const{return {x*b.x,y*b.y,z*b.z};}
  V operator*(float a)const{return {x*a,y*a,z*a};}
};
float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
struct Pixel {unsigned char r,g,b,h;};
constexpr int spp=768, depth=5;
int nx,nz,W,H,step,N;
vector<Pixel> scene,output;
vector<unsigned char> mask,top,valid;
V suns[3],directions[spp];
thread_local unsigned state;
float rnd(){state^=state<<13;state^=state>>17;state^=state<<5;return (state>>8)*(1.f/16777216.f);}
V diffuse(V n){
  // Cosine-weighted hemisphere with a tangent basis for axis-aligned faces.
  float x,z,r;
  do{x=2*rnd()-1;z=2*rnd()-1;r=x*x+z*z;}while(r>=1);
  float y=sqrtf(1-r);
  if(n.x!=0)return {n.x*y,x,z};
  if(n.z!=0)return {x,z,n.z*y};
  return {x,y,z};
}
struct Hit {V point,n,albedo;};
// Empty cells are skipped in six-metre blocks. Occupied ones are traversed
// to their exact one-metre voxel boundaries, including roof intersections.
bool trace(V o,V d,Hit* hit) {
  const int sx=d.x>0,sz=d.z>0;
  const float ix=1.f/(abs(d.x)+1e-8f),iz=1.f/(abs(d.z)+1e-8f);
  const float floorT=d.y<0?-o.y/d.y:1e6f;
  const float limit=min(82.f,d.y>0?(54.f-o.y)/d.y:82.f);
  float t=0;
  V normal={0,1,0};
  while (t<limit){
    V p=o+d*t;
    int x=int(p.x),z=int(p.z);
    if(unsigned(x)>=W || unsigned(z)>=H)return false;
    int i=x/step,j=z/step;
    bool empty=top[j*nx+i]==0;
    int size=empty?step:1;
    float a=((empty?i*step:x)+sx*size-p.x)*(sx?ix:-ix);
    float b=((empty?j*step:z)+sz*size-p.z)*(sz?iz:-iz);
    float edge=t+min(a,b)+.0002f;
    if(!empty || floorT<=edge){
      Pixel m=scene[z*W+x];
      float height=m.h*.5f;
      float q=height>0?(p.y<=height?t:(d.y<0?(height-o.y)/d.y:1e6f)):floorT;
      if(q<=edge && q<limit) {
        if(!hit)return true;
        if(q>t || !height)normal={0,1,0};
        V at=o+d*q;
        if(!height) m=scene[clamp(int(at.z),0,H-1)*W+clamp(int(at.x),0,W-1)];
        hit->point=at+normal*.003f;
        hit->n=normal;
        hit->albedo=V{float(m.r),float(m.g),float(m.b)}*(1.f/255.f);
        return true;
      }
    }
    normal=a<b?V{sx?-1.f:1.f,0,0}:V{0,0,sz?-1.f:1.f};
    t=max(edge,t+.00015f);
  }
  return false;
}
unsigned char encode(float a){return (unsigned char)roundf(255*sqrtf(clamp(a,0.f,1.f)));}
void bake(int index) {
  int u=index%nx, v=(index%N)/nx;
  float y=index<N?.34f:7.5f;
  int x=u*step+step/2, z=v*step+step/2;
  if(!mask[index%N])return;
  if(scene[z*W+x].h*.5f>=y) {
    // Move probes embedded in a building to the closest free subcell.
    int best=1000,xx=x,zz=z;
    for(int a=x-3;a<x+3;a++)for(int b=z-3;b<z+3;b++){
      int delta=(a-x)*(a-x)+(b-z)*(b-z);
      if(delta<best && scene[b*W+a].h*.5f<y){best=delta;xx=a;zz=b;}
    }
    if(best==1000)return;
    x=xx;z=zz;
  }
  state=12337u+index*2971215073u;
  valid[index]=1;
  V origin={x+.5f,y,z+.5f},sky={},sun[3]={};
  int open=0;
  for(V d: directions) {
    V through={1,1,1},o=origin;
    for(int k=0;k<=depth;k++){
      Hit h;
      if(!trace(o,d,&h)){
        if(!k){if(d.y>0)open++;}
        else if(d.y>0)sky=sky+through*(.52f+.48f*d.y);
        break;
      }
      if(k==depth)break;
      through=through*h.albedo;
      for(int j=0;j<3;j++) {
        float cosine=dot(h.n,suns[j]);
        if(cosine>0 && !trace(h.point,suns[j],nullptr))sun[j]=sun[j]+through*cosine;
      }
      o=h.point; d=diffuse(h.n);
    }
  }
  // Three weather bases share path samples to prevent colour noise when changing presets.
  const V tint[3]={{1,.51f,.25f},{1,.93f,.83f},{.55f,.63f,.7f}};
  const float weight[3]={1.28f,1.05f,.26f};
  for(int j=0;j<3;j++) {
    V c=(sky*V{.66f,.75f,.88f}+sun[j]*tint[j]*weight[j])*(1.f/spp);
    output[index+2*N*j]={encode(c.x),encode(c.y),encode(c.z),(unsigned char)min(255,open*510/(int)spp)};
  }
}
int main(int argc,char**argv){
  if(argc!=7)return 2;
  nx=atoi(argv[1]);nz=atoi(argv[2]);step=atoi(argv[3]);W=nx*step;H=nz*step;N=nx*nz;
  scene.resize(W*H);mask.resize(N);top.resize(N);valid.resize(N*2);output.resize(N*6,{0,0,0,255});
  auto read=[](const char* path,void* data,size_t n){
    auto f=fopen(path,"rb");if(!f || fread(data,1,n,f)!=n)exit(3);fclose(f);
  };
  read("surface.bin",scene.data(),scene.size()*sizeof(Pixel));read("mask.bin",mask.data(),N);
  for(int z=0;z<H;z++)for(int x=0;x<W;x++){
    auto& h=top[(z/step)*nx+x/step];h=max(h,scene[z*W+x].h);
  }
  for(int j=0;j<3;j++){
    float rad=atof(argv[4+j])*.0174532925f,z=j==1?-56:-65;
    float inv=cosf(rad)/hypotf(95,z);suns[j]={-95*inv,sinf(rad),z*inv};
  }
  for(int i=0;i<spp;i++){
    float y=(2.f*i+1)/spp-1,r=sqrtf(1-y*y),a=2.39996323f*i;
    directions[i]={r*cosf(a),y,r*sinf(a)};
  }
  atomic<int> queue{0};
  vector<thread> pool;
  for(int i=0;i<min(8u,max(1u,thread::hardware_concurrency()));i++)pool.emplace_back([&]{
    for(;;){int row=queue++;if(row>=nz*2)return;
      if(row%100==0)fprintf(stderr,"row %d/%d\n",row,2*nz);
      for(int j=0;j<nx;j++)bake(row*nx+j);
    }
  });
  for(auto& t:pool)t.join();
  // Extend neighbouring probes across hidden interiors for bilinear filtering.
  for(int i=0;i<2*N;i++)if(mask[i%N]&&!valid[i]){
    int nearest=-1,dist=10000;
    for(int z=-6;z<=6;z++)for(int x=-6;x<=6;x++){
      int k=i+z*nx+x;
      if(k>=0 && k<2*N && k/N==i/N && valid[k] && x*x+z*z<dist){nearest=k;dist=x*x+z*z;}
    }
    if(nearest>=0)for(int j=0;j<3;j++)output[i+j*2*N]=output[nearest+j*2*N];
  }
  auto f=fopen("indirect.bin","wb");if(!f)return 4;
  bool ok=fwrite(output.data(),4,output.size(),f)==output.size();fclose(f);
  fprintf(stderr,"%ld probes at %d samples, depth %d\n",long(count(valid.begin(),valid.end(),1)),spp,depth);
  return ok?0:5;
}
