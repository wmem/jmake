/**
 * \file cm_dcp.c
 *
 * \brief Data compress algorithm.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#include "cm_dcp.h"

//------------------------------------------------------------------------------
// Data small translate
//------------------------------------------------------------------------------

/* Interpret modulo-width delta bits without signed overflow or out-of-range casts. */
static int16_t __signed16(uint16_t value)
{
    return value <= INT16_MAX ? (int16_t)value
                             : (int16_t)(-1 - (int32_t)(UINT16_MAX - value));
}

static int32_t __signed32(uint32_t value)
{
    return value <= INT32_MAX ? (int32_t)value
                             : -1 - (int32_t)(UINT32_MAX - value);
}

void cm_dcp16_small_sub(int16_t* p_data, uint32_t count)
{
    if (!count) return;
    int16_t last = p_data[0];
    for (uint32_t i = 1; i < count; ++i) {
        int16_t current = p_data[i];
        p_data[i] = __signed16((uint16_t)((uint32_t)(uint16_t)current -
                                         (uint32_t)(uint16_t)last));
        last = current;
    }
}

void cm_dcp16_small_add(int16_t* p_data, uint32_t count)
{
    for (uint32_t i = 1; i < count; ++i) {
        p_data[i] = __signed16((uint16_t)((uint32_t)(uint16_t)p_data[i] +
                                         (uint32_t)(uint16_t)p_data[i - 1]));
    }
}

void cm_dcp32_small_sub(int32_t* p_data, uint32_t count)
{
    if (!count) return;
    int32_t last = p_data[0];
    for (uint32_t i = 1; i < count; ++i) {
        int32_t current = p_data[i];
        p_data[i] = __signed32((uint32_t)current - (uint32_t)last);
        last = current;
    }
}

void cm_dcp32_small_add(int32_t* p_data, uint32_t count)
{
    for (uint32_t i = 1; i < count; ++i) {
        p_data[i] = __signed32((uint32_t)p_data[i] + (uint32_t)p_data[i - 1]);
    }
}

//------------------------------------------------------------------------------
// 8bit encode and decode
//------------------------------------------------------------------------------

int cm_dcp16_8bit_encode(uint16_t* p_data,
                         uint32_t  count,
                         uint8_t*  p_buf,
                         uint32_t  size)
{
    if (count && (!p_data || !p_buf || !size)) return -1;

    //compress
    uint16_t temp;
    int      pos = 0;

    for (uint32_t i = 0; i < count; ++i) {
        temp = p_data[i];

        while (1) {
            //Overflow
            if ((uint32_t)pos >= size) {
                pos = -1;
                break;
            }

            //Lowest 7 bit
            p_buf[pos] = temp & 0x7F;

            //High bit is not zero
            if (temp & (~0x7F)) {
                p_buf[pos] |= 0x80;
                pos++;
                temp >>= 7;
                continue;

                //High bit is zero
            } else {
                pos++;
                break;
            }
        }

        //Pos overflow exit
        if (pos < 0) {
            break;
        }
    }

    return pos;
}

int cm_dcp16_8bit_decode(uint8_t* p_buf, uint32_t size,
                            uint16_t* p_data, uint32_t count)
{
    int pos = 0;
    unsigned shift = 0;
    uint32_t value = 0;
    if (!size) return 0;
    if (!p_buf || !p_data || !count) return -1;

    for (uint32_t i = 0; i < size; ++i) {
        uint32_t part = p_buf[i] & 0x7f;
        if ((uint32_t)pos >= count || part > (UINT32_C(0xffff) >> shift)) {
            return -1;
        }
        value |= part << shift;
        if (p_buf[i] & 0x80) {
            if (shift >= 14) return -1;
            shift += 7;
        } else {
            p_data[pos++] = (uint16_t)value;
            value = 0;
            shift = 0;
        }
    }
    /* A final continuation byte is a truncated value, not a successful prefix. */
    return shift ? -1 : pos;
}

int cm_dcp32_8bit_encode(uint32_t* p_data,
                         uint32_t  count,
                         uint8_t*  p_buf,
                         uint32_t  size)
{
    if (count && (!p_data || !p_buf || !size)) return -1;

    //compress
    uint32_t temp;
    int      pos = 0;

    for (uint32_t i = 0; i < count; ++i) {
        temp = p_data[i];

        while (1) {
            //Overflow
            if ((uint32_t)pos >= size) {
                pos = -1;
                break;
            }

            //Lowest 7 bit
            p_buf[pos] = temp & 0x7F;

            //High bit is not zero
            if (temp & (~0x7FUL)) {
                p_buf[pos] |= 0x80;
                pos++;
                temp >>= 7;
                continue;

                //High bit is zero
            } else {
                pos++;
                break;
            }
        }

        //Pos overflow exit
        if (pos < 0) {
            break;
        }
    }

    return pos;
}

int cm_dcp32_8bit_decode(uint8_t* p_buf, uint32_t size,
                            uint32_t* p_data, uint32_t count)
{
    int pos = 0;
    unsigned shift = 0;
    uint32_t value = 0;
    if (!size) return 0;
    if (!p_buf || !p_data || !count) return -1;

    for (uint32_t i = 0; i < size; ++i) {
        uint32_t part = p_buf[i] & 0x7f;
        if ((uint32_t)pos >= count || part > (UINT32_MAX >> shift)) {
            return -1;
        }
        value |= part << shift;
        if (p_buf[i] & 0x80) {
            if (shift >= 28) return -1;
            shift += 7;
        } else {
            p_data[pos++] = (uint32_t)value;
            value = 0;
            shift = 0;
        }
    }
    /* A final continuation byte is a truncated value, not a successful prefix. */
    return shift ? -1 : pos;
}

//------------------------------------------------------------------------------
// Interface
//------------------------------------------------------------------------------
int cm_dcp16_compress(int16_t* p_data,
                      uint32_t count,
                      uint8_t* p_buf,
                      uint32_t size)
{
    if (count && (!p_data || !p_buf || !size)) return -1;

    //small translate
    cm_dcp16_small_sub(p_data, count);

    //Zigzag translate
    uint16_t* p_zigzag = (uint16_t*)p_data;
    for (uint32_t i = 0; i < count; ++i) {
        p_zigzag[i] = cm_dcp16_int2zig(p_data[i]);
    }

    //8bit encode
    return cm_dcp16_8bit_encode(p_zigzag, count, p_buf, size);
}

int cm_dcp16_decompress(uint8_t* p_buf,
                        uint32_t size,
                        int16_t* p_data,
                        uint32_t count)
{
    int       ret;
    uint16_t* p_zigzag = (uint16_t*)p_data;

    //8bit decode
    ret = cm_dcp16_8bit_decode(p_buf, size, p_zigzag, count);
    if (ret < 0) {
        return -1;
    }

    //zigzag translate
    for (int i = 0; i < ret; ++i) {
        p_data[i] = cm_dcp16_zig2int(p_zigzag[i]);
    }

    //small decode translate
    cm_dcp16_small_add(p_data, ret);

    return ret;
}

int cm_dcp32_compress(int32_t* p_data,
                      uint32_t count,
                      uint8_t* p_buf,
                      uint32_t size)
{
    if (count && (!p_data || !p_buf || !size)) return -1;

    //small translate
    cm_dcp32_small_sub(p_data, count);

    //Zigzag translate
    uint32_t* p_zigzag = (uint32_t*)p_data;
    for (uint32_t i = 0; i < count; ++i) {
        p_zigzag[i] = cm_dcp32_int2zig(p_data[i]);
    }

    //8bit encode
    return cm_dcp32_8bit_encode(p_zigzag, count, p_buf, size);
}

int cm_dcp32_decompress(uint8_t* p_buf,
                        uint32_t size,
                        int32_t* p_data,
                        uint32_t count)
{
    int       ret;
    uint32_t* p_zigzag = (uint32_t*)p_data;

    //8bit decode
    ret = cm_dcp32_8bit_decode(p_buf, size, p_zigzag, count);
    if (ret < 0) {
        return -1;
    }

    //zigzag translate
    for (int i = 0; i < ret; ++i) {
        p_data[i] = cm_dcp32_zig2int(p_zigzag[i]);
    }

    //small decode translate
    cm_dcp32_small_add(p_data, ret);

    return ret;
}

//end file
