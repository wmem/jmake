#define _GNU_SOURCE
#include <sys/types.h>
#include <sys/stat.h>
#include <sys/wait.h>
#include <sys/file.h>
#include <sys/prctl.h>
#include <poll.h>
#include <fcntl.h>
#include <unistd.h>
#include <signal.h>
#include <errno.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <limits.h>
#include <time.h>
#include <dirent.h>

/* One installed binary: per-action argv runner and request lock/subreaper.
 * Specs are NUL-delimited, immutable, private files; no shell decoding occurs. */
static volatile sig_atomic_t stopped;
static void stop(int sig) { (void)sig; stopped=1; }
static void die(const char *s) { perror(s); exit(65); }
static char **readspec(const char *path) {
 FILE *f=fopen(path,"rb"); if(!f) die(path);
 if(fseek(f,0,SEEK_END)) die("seek");
 long n=ftell(f); rewind(f);
 if(n<=0 || n>64*1024*1024) die("spec size");
 char *b=calloc((size_t)n+1,1); if(!b) die("alloc");
 if(fread(b,1,(size_t)n,f)!=(size_t)n || b[n-1]) die("spec data");
 fclose(f);
 size_t count=0; for(long i=0;i<n;i++) if(!b[i]) count++;
 char **v=calloc(count+1,sizeof(char*)); if(!v) die("alloc");
 size_t j=0; for(long i=0;i<n;) {v[j++]=b+i; i+=(long)strlen(b+i)+1;} return v;
}
static int waitcode(int s) {return WIFEXITED(s)?WEXITSTATUS(s):WIFSIGNALED(s)?128+WTERMSIG(s):1;}
static int regular(const char *p) { struct stat st; return !lstat(p,&st) && S_ISREG(st.st_mode); }
/* Ninja's GCC parser splits literal single quotes. Parse GCC Make escaping here
 * and use Ninja's line-based dependency protocol with the original paths. */
static int dependency_token(const char *token,const char *cwd,const char *id) {
 char absolute[PATH_MAX];
 if(token[0]=='/') {
  if(strlen(token)>=sizeof absolute) return 0;
  strcpy(absolute,token);
 } else if(snprintf(absolute,sizeof absolute,"%s/%s",cwd,token)>=(int)sizeof absolute) return 0;
 /* realpath normalizes relative components to the same identity as the graph. */
 char *canonical=realpath(absolute,NULL);
 if(!canonical) {fprintf(stderr,"unreadable declared dependency: %s\n",absolute);return 0;}
 if(strchr(canonical,'\n')||strchr(canonical,'\r')) {free(canonical);return 0;}
 printf("JMAKE_DEP_%s: %s\n",id,canonical);free(canonical);return 1;
}
static int emit_dependencies(const char *path,const char *cwd,const char *id) {
 FILE *f=fopen(path,"rb");if(!f) return 0;
 if(fseek(f,0,SEEK_END)) {fclose(f);return 0;}
 long length=ftell(f);rewind(f);
 if(length<1||length>64*1024*1024) {fclose(f);return 0;}
 char *data=malloc((size_t)length+1),*token=malloc((size_t)length+1);
 if(!data||!token) die("depfile allocation");
 int valid=fread(data,1,(size_t)length,f)==(size_t)length&&!ferror(f);
 if(valid&&memchr(data,0,(size_t)length)) valid=0;
 fclose(f);data[length]=0;
 size_t used=0;int dependencies=0,target=0,rules=0;
 for(long i=0;valid&&i<=length;i++) {
  int c=(unsigned char)data[i];
  if(c=='\\') {
   if(i+1>=length) {valid=0;break;}
   int next=(unsigned char)data[i+1];
   if(next=='\\') {
    long end=i;while(end<length&&data[end]=='\\')end++;
    if(end<length&&(data[end]==' '||data[end]=='\t')) {
     long count=end-i;
     for(long slash=0;slash<count/2;slash++)token[used++]='\\';
     if(count%2) {token[used++]=data[end];i=end;} else i=end-1;
     continue;
    }
   }
   if(next=='\n') {i++;continue;}
   if(next=='\r'&&i+2<length&&data[i+2]=='\n') {i+=2;continue;}
   if(next==' '||next=='\t'||next=='#'||next==':') {token[used++]=(char)next;i++;continue;}
   /* GCC preserves ordinary literal backslashes; only whitespace escapes strip. */
   token[used++]='\\';continue;
  }
  if(c=='$'&&i+1<length&&data[i+1]=='$') {token[used++]='$';i++;continue;}
  if(c==':'&&!dependencies&&(i+1==length||data[i+1]==' '||data[i+1]=='\t'||data[i+1]=='\n'||data[i+1]=='\r')) {
   if(!target&&!used) {valid=0;break;}
   used=0;dependencies=1;rules++;continue;
  }
  if(c=='#') {while(i<length&&data[i]!='\n')i++;c='\n';}
  if(!c||c==' '||c=='\t'||c=='\r'||c=='\n') {
   if(used) {token[used]=0;if(dependencies)valid=dependency_token(token,cwd,id);else target=1;used=0;}
   if(c=='\n'||!c) {if(target&&!dependencies)valid=0;dependencies=0;target=0;}
   continue;
  }
  token[used++]=(char)c;
 }
 free(data);free(token);fflush(stdout);return valid&&rules>0;
}
static int safe_parent(const char *p) {
 char b[PATH_MAX]; if(strlen(p)>=sizeof b || p[0]!='/') return 0; strcpy(b,p);
 for(char *c=b+1;*c;c++) if(*c=='/') { *c=0; struct stat s;
  if(lstat(b,&s) || !S_ISDIR(s.st_mode)) return 0;
  *c='/'; }
 return 1;
}
/* Validate the leaf as well as its parents before any producer can open it.
 * Checking only after exec is too late for a redirected existing destination. */
static int safe_destination(const char *p) {
 struct stat st;if(!safe_parent(p))return 0;
 if(lstat(p,&st))return errno==ENOENT;
 return S_ISREG(st.st_mode);
}
static int safe_group(int n,char **outputs,const char *depfile) {
 for(int i=0;i<n;i++)if(!safe_destination(outputs[i])) {fprintf(stderr,"unsafe output destination: %s\n",outputs[i]);return 0;}
 if(*depfile&&!safe_destination(depfile)) {fprintf(stderr,"unsafe depfile destination: %s\n",depfile);return 0;}
 return 1;
}
#define POLICY_SENTINEL "@jmake-edge-policy-v1"
static int valid_id(const char *id) {return strlen(id)==24&&strspn(id,"0123456789abcdef")==24;}
static int managed_path(const char *root,const char *state,const char *file) {
 size_t n=strlen(root),m=strlen(state);if(file[0]!='/'||strncmp(root,file,n)||file[n]!='/'||(!strncmp(state,file,m)&&(file[m]=='/'||!file[m]))) return 0;
 const char *part=file+1;while(*part) {const char *end=strchr(part,'/');size_t len=end?(size_t)(end-part):strlen(part);if(!len||(len==1&&part[0]=='.')||(len==2&&!strncmp(part,"..",2)))return 0;if(!end)break;part=end+1;}return 1;
}
static int state_root(const char *state,char *root) {
 size_t n=strlen(state);if(n<8||n>=PATH_MAX||strcmp(state+n-7,"/.jmake"))return 0;memcpy(root,state,n-7);root[n-7]=0;return root[0]=='/';
}
static int remove_tree(const char *file) {
 struct stat st;if(lstat(file,&st))return errno==ENOENT;
 if(!S_ISDIR(st.st_mode))return unlink(file)==0;
 DIR *dir=opendir(file);if(!dir)return 0;struct dirent *entry;int ok=1;
 while((entry=readdir(dir))) {if(!strcmp(entry->d_name,".")||!strcmp(entry->d_name,".."))continue;char member[PATH_MAX];if(snprintf(member,sizeof member,"%s/%s",file,entry->d_name)>=(int)sizeof member||!remove_tree(member)){ok=0;break;}}
 closedir(dir);return ok&&rmdir(file)==0;
}
static int copy_regular(const char *source,const char *dest) {
 int from=open(source,O_RDONLY|O_CLOEXEC|O_NOFOLLOW);if(from<0)return 0;struct stat st;
 if(fstat(from,&st)||!S_ISREG(st.st_mode)){close(from);return 0;}
 int to=open(dest,O_WRONLY|O_CREAT|O_EXCL|O_CLOEXEC|O_NOFOLLOW,0600);if(to<0){close(from);return 0;}
 char bytes[65536];int ok=1;ssize_t count;
 while((count=read(from,bytes,sizeof bytes))) {if(count<0){if(errno==EINTR)continue;ok=0;break;}ssize_t written=0;while(written<count){ssize_t n=write(to,bytes+written,(size_t)(count-written));if(n<0&&errno==EINTR)continue;if(n<=0){ok=0;break;}written+=n;}if(!ok)break;}
 struct timespec times[2]={st.st_atim,st.st_mtim};if(ok&&(fchmod(to,st.st_mode&07777)||futimens(to,times)))ok=0;
 if(close(from))ok=0;
 if(close(to))ok=0;
 return ok;
}
static int temporary_path(char *temp,size_t size,const char *output,const char *id) {return snprintf(temp,size,"%s.jmake-restore-%s",output,id)<(int)size;}
static int backup_prepare(const char *backup,const char *id,int n,char **outputs) {
 if(mkdir(backup,0700))return 0;
 for(int i=0;i<n;i++) {char file[PATH_MAX],temp[PATH_MAX];struct stat st;
  if(!temporary_path(temp,sizeof temp,outputs[i],id)||!lstat(temp,&st)||errno!=ENOENT)return 0;
  if(!lstat(outputs[i],&st)) {if(!S_ISREG(st.st_mode)||snprintf(file,sizeof file,"%s/%d",backup,i)>=(int)sizeof file||!copy_regular(outputs[i],file))return 0;}
  else {if(errno!=ENOENT||snprintf(file,sizeof file,"%s/absent.%d",backup,i)>=(int)sizeof file)return 0;int fd=open(file,O_WRONLY|O_CREAT|O_EXCL|O_CLOEXEC|O_NOFOLLOW,0600);if(fd<0)return 0;if(close(fd))return 0;}
 }
 char temp[PATH_MAX],ready[PATH_MAX];if(snprintf(temp,sizeof temp,"%s/ready.tmp",backup)>=(int)sizeof temp||snprintf(ready,sizeof ready,"%s/ready",backup)>=(int)sizeof ready)return 0;
 FILE *f=fopen(temp,"wx");if(!f)return 0;int ok=fprintf(f,"JMAKE_BACKUP_V1 %d\n",n)>0;if(fclose(f))ok=0;return ok&&rename(temp,ready)==0;
}
static int ensure_parent(const char *file) {
 char name[PATH_MAX];if(strlen(file)>=sizeof name)return 0;strcpy(name,file);
 for(char *part=name+1;*part;part++)if(*part=='/') {*part=0;struct stat st;if(lstat(name,&st)){if(errno!=ENOENT||mkdir(name,0777))return 0;if(lstat(name,&st))return 0;}if(!S_ISDIR(st.st_mode))return 0;*part='/';}
 return 1;
}
static int safe_existing_parents(const char *file) {
 char name[PATH_MAX];if(strlen(file)>=sizeof name)return 0;strcpy(name,file);
 for(char *part=name+1;*part;part++)if(*part=='/') {*part=0;struct stat st;if(lstat(name,&st))return errno==ENOENT;if(!S_ISDIR(st.st_mode))return 0;*part='/';}
 return 1;
}
static int restore_outputs(const char *state,const char *id,const char *root,int n,char **outputs) {
 char backup[PATH_MAX],ready[PATH_MAX];if(snprintf(backup,sizeof backup,"%s/backups/%s",state,id)>=(int)sizeof backup||snprintf(ready,sizeof ready,"%s/ready",backup)>=(int)sizeof ready)return 0;
 if(!safe_existing_parents(ready))return 0;
 struct stat st;if(lstat(ready,&st))return errno==ENOENT; /* No committed backup means the writer never started. */
 if(!S_ISREG(st.st_mode)||!safe_parent(ready))return 0;
 FILE *f=fopen(ready,"r");int saved=0;if(!f)return 0;int ok=fscanf(f,"JMAKE_BACKUP_V1 %d",&saved)==1&&saved==n;fclose(f);if(!ok)return 0;
 /* Check the complete group and every destination before the first mutation. */
 for(int i=0;i<n;i++) {char file[PATH_MAX],absent[PATH_MAX];if(!managed_path(root,state,outputs[i])||!ensure_parent(outputs[i]))return 0;
  if(lstat(outputs[i],&st)){if(errno!=ENOENT)return 0;}else if(!S_ISREG(st.st_mode))return 0;
  if(snprintf(file,sizeof file,"%s/%d",backup,i)>=(int)sizeof file||snprintf(absent,sizeof absent,"%s/absent.%d",backup,i)>=(int)sizeof absent)return 0;
  int present=regular(file),missing=regular(absent);if(present==missing)return 0;
 }
 for(int i=0;i<n;i++) {char file[PATH_MAX],temp[PATH_MAX];if(snprintf(file,sizeof file,"%s/%d",backup,i)>=(int)sizeof file)return 0;
  if(regular(file)) {if(!temporary_path(temp,sizeof temp,outputs[i],id)||!safe_parent(temp))return 0;
   if(!lstat(temp,&st)){if(!S_ISREG(st.st_mode)||unlink(temp))return 0;}else if(errno!=ENOENT)return 0;
   if(!copy_regular(file,temp)||rename(temp,outputs[i]))return 0;
  }else if(unlink(outputs[i])&&errno!=ENOENT)return 0;
 }
 return 1;
}
static int restore_edge(const char *state,const char *spec,const char *id,const char *expected_root) {
 char root[PATH_MAX];if(!valid_id(id)||!state_root(state,root)||strcmp(root,expected_root))return 64;
 char **v=readspec(spec);int n=atoi(v[0]);if(n<1)return 64;
 if(!restore_outputs(state,id,root,n,v+1)){fprintf(stderr,"cannot restore protected output group %s: %s\n",id,strerror(errno));return 65;}return 0;
}
static void drain(void);
static int edge(const char *state,const char *spec,const char *id) {
 if(!valid_id(id)) return 64;
 char pending[PATH_MAX], confirmed[PATH_MAX], cancel[PATH_MAX];
 snprintf(pending,sizeof pending,"%s/pending/%s",state,id);
 snprintf(confirmed,sizeof confirmed,"%s/confirmed/%s",state,id);
 snprintf(cancel,sizeof cancel,"%s/cancel",state);
 if(!access(cancel,F_OK)) return 130;
 char **v=readspec(spec); int k=0, n=atoi(v[k++]); char **outputs=v+k; k+=n;
 char *depfile=v[k++],*cwd=v[k++]; int envn=atoi(v[k++]); char **env=v+k; k+=envn;
 int preserve=0;if(v[k]&&!strcmp(v[k],POLICY_SENTINEL)) {if(!v[k+1]||!v[k+2])return 64;preserve=!strcmp(v[k+1],"preserve");if(!preserve&&strcmp(v[k+1],"discard"))return 64;k+=3;}
 char **argv=v+k; if(!*argv || n<1) return 64;
 char root[PATH_MAX],backup[PATH_MAX];if(!state_root(state,root)||snprintf(backup,sizeof backup,"%s/backups/%s",state,id)>=(int)sizeof backup)return 64;
 for(int i=0;i<n;i++)if(!managed_path(root,state,outputs[i]))return 65;
 if(*depfile&&!managed_path(root,state,depfile))return 65;
 if(prctl(PR_SET_CHILD_SUBREAPER,1))die("edge subreaper");
 if(!safe_parent(pending)||!safe_parent(confirmed)||!safe_parent(cancel))return 65;
 char backups[PATH_MAX];if(snprintf(backups,sizeof backups,"%s/backups",state)>=(int)sizeof backups||!safe_parent(backups))return 65;
 if(mkdir(backups,0700)&&errno!=EEXIST)die("backup directory");
 struct stat backup_stat;if(lstat(backups,&backup_stat)||!S_ISDIR(backup_stat.st_mode))return 65;
 /* A stale successful backup must be removed before this pending transaction exists. */
 if(!access(pending,F_OK)) {fprintf(stderr,"pending edge requires recovery: %s\n",id);return 65;}
 if(!safe_parent(backup)||!remove_tree(backup))die("remove stale backup");
 /* pending contains the exact old output group and survives every error. */
 if(link(spec,pending)) {perror("register pending (recover first)"); return 65;}
 /* Every refused retry remains recoverable, including a late destination alias. */
 if(unlink(confirmed) && errno!=ENOENT) die("unconfirm");
 if(!safe_group(n,outputs,depfile))return 65;
 if(preserve&&!backup_prepare(backup,id,n,outputs))die("prepare complete output backup");
 if(*depfile&&unlink(depfile)&&errno!=ENOENT) die("remove old depfile");
 /* Backup/depfile preparation can yield to other processes. Recheck the whole
  * group immediately before starting the external writer, without a cache. */
 if(!safe_group(n,outputs,depfile))return 65;
 pid_t child=fork(); if(child<0) die("fork");
 if(!child) {prctl(PR_SET_PDEATHSIG,SIGKILL); if(getppid()==1) _exit(130);
  if(chdir(cwd)) die(cwd);
  for(int i=0;i<envn;i++) {char *eq=strchr(env[i],'='); if(!eq) _exit(64); *eq=0; if(setenv(env[i],eq+1,1)) die("setenv");}
  execvp(argv[0],argv); perror(argv[0]); _exit(127); }
 int status; while(waitpid(child,&status,0)<0) if(errno!=EINTR) die("wait");
 drain();int code=waitcode(status); if(code) goto failed;
 for(int i=0;i<n;i++) if(!safe_parent(outputs[i]) || !regular(outputs[i])) {fprintf(stderr,"missing regular output: %s\n",outputs[i]);code=65;goto failed;}
 if(*depfile && (!safe_parent(depfile)||!regular(depfile)||!emit_dependencies(depfile,cwd,id))) {fprintf(stderr,"missing or invalid GCC depfile: %s\n",depfile);code=65;goto failed;}
 if(rename(pending,confirmed)) die("confirm");
 if(preserve&&!remove_tree(backup))fprintf(stderr,"jmake: could not reclaim confirmed backup %s\n",backup);
 return 0;
 failed:
 if(preserve&&!restore_outputs(state,id,root,n,outputs)) {fprintf(stderr,"could not restore protected outputs: %s\n",strerror(errno));return 65;}
 return code;
}
static int children(pid_t *p,size_t cap) {
 char path[100]; snprintf(path,sizeof path,"/proc/self/task/%d/children",getpid());
 FILE *f=fopen(path,"r"); if(!f) die("proc children"); int n=0; long id;
 while(n<(int)cap && fscanf(f,"%ld",&id)==1) p[n++]=(pid_t)id;
 fclose(f); return n;
}
static void drain(void) {pid_t p[4096]; for(;;) {int n=children(p,4096); if(!n) break;
 for(int i=0;i<n;i++) kill(p[i],SIGKILL);
 for(int i=0;i<n;i++) while(waitpid(p[i],NULL,0)<0 && errno==EINTR) {} }}
static void reap_orphans(pid_t keep) {
 pid_t p[4096];int n=children(p,4096);for(int i=0;i<n;i++) if(p[i]!=keep) {kill(p[i],SIGKILL);while(waitpid(p[i],NULL,0)<0&&errno==EINTR) {}}
}
static int holder(const char *path,const char *shared_path,pid_t parent) {
 signal(SIGINT,stop); signal(SIGTERM,stop); signal(SIGPIPE,SIG_IGN);
 if(prctl(PR_SET_CHILD_SUBREAPER,1) || prctl(PR_SET_PDEATHSIG,SIGTERM)) die("prctl");
 if(getppid()!=parent) return 130;
 /* 同一监督进程持有工程共享锁和隔离目录独占锁，回收全部子进程后才释放。 */
 int shared_fd=-1;
 if(shared_path) {
  shared_fd=open(shared_path,O_CREAT|O_RDWR|O_CLOEXEC|O_NOFOLLOW,0600);if(shared_fd<0)die("shared lock");
  while(flock(shared_fd,LOCK_SH|LOCK_NB)) {if(errno!=EWOULDBLOCK&&errno!=EINTR)die("shared flock");if(stopped)return 130;struct timespec t={0,10000000};nanosleep(&t,NULL);}
 }
 int fd=open(path,O_CREAT|O_RDWR|O_CLOEXEC|O_NOFOLLOW,0600); if(fd<0) die("lock");
 while(flock(fd,LOCK_EX|LOCK_NB)) {if(errno!=EWOULDBLOCK&&errno!=EINTR) die("flock"); if(stopped) return 130; struct timespec t={0,10000000}; nanosleep(&t,NULL);}
 puts("READY"); fflush(stdout); pid_t child=0; int closing=0; char line[PATH_MAX+32]; size_t len=0;
 while(!closing&&!stopped) {
  struct pollfd p={.fd=STDIN_FILENO,.events=POLLIN|POLLHUP}; int r=poll(&p,1,10);
  if(r>0&&(p.revents&(POLLIN|POLLHUP))) {char c; ssize_t n=read(0,&c,1); if(n<=0) {closing=1;break;}
   if(c!='\n') {if(len+1>=sizeof line) {closing=1;break;} line[len++]=c;}
   else {line[len]=0;len=0;
    if(!strcmp(line,"CANCEL")) {if(child) {kill(-child,SIGINT); kill(child,SIGINT);} stopped=1;}
    else if(!strcmp(line,"CLOSE")) closing=1;
    else if((!strncmp(line,"RUN ",4)||!strncmp(line,"RUN_LOG ",8))&&!child) {int capture=!strncmp(line,"RUN_LOG ",8);char **argv=readspec(line+(capture?8:4)); child=fork(); if(child<0) die("fork");
     if(!child) {setsid(); prctl(PR_SET_PDEATHSIG,SIGKILL);
      if(capture) {if(!argv[0]||!argv[1]||!argv[2])_exit(64);
       for(int i=0;i<2;i++){int out=open(argv[i],O_WRONLY|O_TRUNC|O_CLOEXEC|O_NOFOLLOW);if(out<0)die("output");if(dup2(out,i+1)<0)die("dup2");close(out);}argv+=2;
      }else dup2(2,1);
      execvp(argv[0],argv); perror(argv[0]); _exit(127);}}
    else {fprintf(stderr,"invalid guardian request\n");closing=1;}
   }
  }
  if(child) {reap_orphans(child);int status; pid_t done=waitpid(child,&status,WNOHANG); if(done==child) {child=0;drain();printf("DONE %d\n",waitcode(status));fflush(stdout);}}
 }
 if(child) {kill(-child,SIGKILL);kill(child,SIGKILL);} drain(); close(fd); if(shared_fd>=0)close(shared_fd); return stopped?130:0;
}
int main(int argc,char **argv) {
 if(argc>=3&&!strcmp(argv[1],"--stamp")) {
  for(int i=3;i<argc;i++) if(!safe_parent(argv[i])||!regular(argv[i])) {fprintf(stderr,"missing instance output: %s\n",argv[i]);return 65;}
  if(!safe_destination(argv[2])) {fprintf(stderr,"unsafe instance marker: %s\n",argv[2]);return 65;}
  int fd=open(argv[2],O_CREAT|O_WRONLY|O_TRUNC|O_NOFOLLOW,0600);if(fd<0) die("stamp");close(fd);return 0;
 }
 if(argc==6&&!strcmp(argv[1],"--restore")) return restore_edge(argv[2],argv[3],argv[4],argv[5]);
 if(argc==5&&!strcmp(argv[1],"--edge")) return edge(argv[2],argv[3],argv[4]);
 if(argc==4&&!strcmp(argv[1],"--lock")) return holder(argv[2],NULL,(pid_t)atoi(argv[3]));
 if(argc==5&&!strcmp(argv[1],"--lock-scope")) return holder(argv[3],argv[2],(pid_t)atoi(argv[4]));
 fprintf(stderr,"jmake-runner: invalid invocation\n"); return 64;
}
