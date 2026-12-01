#include <stdio.h>
#include "board.h"
int main(void) { printf("clock=%d\n", BOARD_CLOCK); return BOARD_CLOCK != 48000000; }
