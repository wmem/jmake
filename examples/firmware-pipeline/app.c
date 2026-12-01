#include <stdint.h>
void Reset_Handler(void);
__attribute__((section(".vectors"), used))
const uintptr_t vectors[] = {0x20002000u, (uintptr_t)Reset_Handler};
/* Explicit 128-byte run-header reservation, aligned at image offset 1024. */
__attribute__((section(".run_header"), used))
const unsigned char run_header[128] = {0x4e, 0x52, 0x4d, 0x46};
void Reset_Handler(void) { for (;;) __asm__ volatile("nop"); }
