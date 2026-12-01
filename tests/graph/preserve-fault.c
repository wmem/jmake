#define _GNU_SOURCE
#include <dlfcn.h>
#include <stdarg.h>
#include <fcntl.h>
#include <unistd.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <errno.h>
static void pause_at(const char *phase) {
 const char *wanted=getenv("JMAKE_FAULT_PHASE"),*marker=getenv("JMAKE_FAULT_MARKER");if(!wanted||!marker||strcmp(wanted,phase))return;
 int (*real_open)(const char*,int,...)=dlsym(RTLD_NEXT,"open");int fd=real_open(marker,O_WRONLY|O_CREAT|O_TRUNC,0600);if(fd<0)_exit(98);
 char pid[40];int n=snprintf(pid,sizeof pid,"%d\n",getpid());if(write(fd,pid,(size_t)n)!=n)_exit(98);close(fd);for(;;)pause();
}
int open(const char *file,int flags,...) {
 mode_t mode=0;if(flags&O_CREAT){va_list args;va_start(args,flags);mode=va_arg(args,mode_t);va_end(args);}
 if((flags&O_CREAT)&&strstr(file,"/backups/")&&strlen(file)>2&&!strcmp(file+strlen(file)-2,"/1"))pause_at("backup");
 int (*real_open)(const char*,int,...)=dlsym(RTLD_NEXT,"open");return real_open(file,flags,mode);
}
int rename(const char *from,const char *to) {
 int (*real_rename)(const char*,const char*)=dlsym(RTLD_NEXT,"rename");
 if(strstr(to,"/backups/")&&strlen(to)>6&&!strcmp(to+strlen(to)-6,"/ready"))pause_at("ready");
 if(strstr(from,".jmake-restore-")&&strlen(to)>2&&!strcmp(to+strlen(to)-2,"/b"))pause_at("restore");
 int result=real_rename(from,to),saved=errno;if(!result&&strstr(to,"/confirmed/"))pause_at("confirmed");errno=saved;return result;
}
