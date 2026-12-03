#include <stdio.h>
#ifdef KERNEL_VALUE
#error 逐源宏泄漏
#endif
int kernel_value(void);
int probe(void);
int main(void) {
    int result = kernel_value() + probe();
    printf("%d\n", result);
    return result == 42 ? 0 : 1;
}
