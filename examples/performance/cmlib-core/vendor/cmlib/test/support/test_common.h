#ifndef CMLIB_TEST_COMMON_H
#define CMLIB_TEST_COMMON_H
#include <cautest/cautest.h>
#include <stdint.h>
#include <stddef.h>
#include <limits.h>
#include <stdlib.h>
#include <string.h>
#include "cm_def.h"
/* Fixed seeds make model tests reproducible without libc rand(). */
static inline uint32_t test_random(uint32_t* state)
{
    *state = *state * UINT32_C(1664525) + UINT32_C(1013904223);
    return *state;
}
#endif
