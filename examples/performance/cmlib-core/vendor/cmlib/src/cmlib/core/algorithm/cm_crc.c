/**
 * \file cm_crc.c
 *
 * \brief CRC algorithm interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#include "cm_crc.h"

static uint8_t __reflect_8(uint8_t data)
{
    uint8_t value = 0;
    uint8_t i     = 1;

    for (; i < 9; i++) {
        if (data & 1) {
            value |= 1 << (8 - i);
        }
        data >>= 1;
    }
    return value;
}

static uint32_t __reflect_n(uint32_t data, uint8_t n)
{
    uint32_t value = 0;
    for (uint8_t i = 1; i < (n + 1); i++) {
        if (data & 1) {
            value |= 1 << (n - i);
        }
        data >>= 1;
    }
    return value;
}

uint8_t
crc_table_create(uint8_t width, uint32_t poly, uint8_t ref_in, void* crc_table)
{
    uint32_t temp, i, j;
    uint32_t data;

    uint32_t top_bit = (1ul << (width - 1));

    uint8_t*  p_table8  = (uint8_t*)crc_table;
    uint16_t* p_table16 = (uint16_t*)crc_table;
    uint32_t* p_table32 = (uint32_t*)crc_table;

    if (width > 32 || width == 0) {
        return 1;
    }

    if (width >= 8) {
        for (i = 0; i < 256; i++) {
            temp = i;
            if (ref_in == 1) {
                temp = __reflect_8(i);
            }

            data = temp << (width - 8);

            for (j = 0; j < 8; j++) {
                if (data & top_bit) {
                    data = (data << 1) ^ poly;
                } else {
                    data <<= 1;
                }
            }
            if (ref_in == 1) {
                data = __reflect_n(data, width);
            }
            data = data & ((((1ul << (width - 1)) - 1) << 1) | 1);

            if (width <= 8) {
                p_table8[i] = data;
            } else if (width <= 16) {
                p_table16[i] = data;
            } else if (width <= 32) {
                p_table32[i] = data;
            }
        }
    } else {
        for (i = 0; i < 256; i++) {
            temp = i;
            if (ref_in == 1) {
                temp = __reflect_8(i);
            }
            data = temp << (width);

            for (j = 0; j < 8; j++) {
                top_bit = 1ul << (8 + width - 1 - j);

                if (data & top_bit) {
                    data &= ~top_bit;
                    data  = data ^ (poly << (7 - j));
                }
            }
            if (ref_in == 1) {
                data = __reflect_n(data, width);
            }
            data = data & ((1ul << width) - 1);

            if (ref_in == 0) {
                data <<= (8 - width);
            }

            p_table8[i] = data;
        }
    }

    return 0;
}

void cm_crc_init(cm_crc_dev_t* p_dev,
                 uint8_t       width,
                 uint32_t      poly,
                 uint32_t      init_val,
                 uint8_t       ref_in,
                 uint8_t       ref_out,
                 uint32_t      xor_out,
                 const void*   p_table)
{
    p_dev->pattern.width    = width;
    p_dev->pattern.poly     = poly;
    p_dev->pattern.init_val = init_val;
    p_dev->pattern.ref_in   = ref_in;
    p_dev->pattern.ref_out  = ref_out;
    p_dev->pattern.xor_out  = xor_out;
    p_dev->p_table          = p_table;

    if (ref_in == 0 && width < 8) {
        p_dev->crc_val = (init_val << (8 - width));
    } else {
        p_dev->crc_val = init_val;
    }
}

void cm_crc_update(cm_crc_dev_t* p_dev, const void* p_buf, uint32_t nbytes)
{
    const uint8_t*    p_data    = (uint8_t*)p_buf;
    cm_crc_pattern_t* p_pattern = &(p_dev->pattern);

    uint32_t crc      = p_dev->crc_val;
    uint8_t  width    = p_pattern->width;
    uint8_t  ref_in   = p_pattern->ref_in;
    uint32_t bit_mask = 0;

    if (width <= 8) {
        const uint8_t* p_table = (const uint8_t*)p_dev->p_table;
        while (nbytes) {
            crc = p_table[crc ^ *p_data++];
            nbytes--;
        }
    } else if (width <= 16) {
        const uint16_t* p_table = (const uint16_t*)p_dev->p_table;
        if (ref_in == 1) {
            while (nbytes) {
                crc = (crc >> 8) ^ p_table[(crc ^ (*p_data++)) & 0xff];
                nbytes--;
            }
        } else {
            bit_mask = ((1ul << width) - 1);
            while (nbytes) {
                crc  = (crc << 8) ^ p_table[(crc >> (width - 8)) ^ (*p_data++)];
                crc &= bit_mask;
                nbytes--;
            }
        }
    } else if (width <= 32) {
        const uint32_t* p_table = (const uint32_t*)p_dev->p_table;
        if (ref_in == 1) {
            while (nbytes) {
                crc = (crc >> 8) ^ p_table[(crc ^ (*p_data++)) & 0xff];
                nbytes--;
            }
        } else {
            bit_mask = ((((1ul << (width - 1)) - 1) << 1) | 1);
            while (nbytes) {
                crc  = (crc << 8) ^ p_table[(crc >> (width - 8)) ^ (*p_data++)];
                crc &= bit_mask;
                nbytes--;
            }
        }
    }

    p_dev->crc_val = crc;
}

uint32_t cm_crc_final(cm_crc_dev_t* p_dev)
{
    cm_crc_pattern_t* p_pattern = &(p_dev->pattern);

    uint32_t crc = p_dev->crc_val;

    if (p_pattern->ref_in == 0 && p_pattern->width < 8) {
        crc >>= (8 - p_pattern->width);
    }

    if (p_pattern->ref_in != p_pattern->ref_out) {
        crc = __reflect_n(crc, p_pattern->width);
    }

    crc = crc ^ p_pattern->xor_out;

    return crc;
}

uint16_t cm_crc_modbus(const void* p_data, uint16_t size)
{
    cm_crc_dev_t crc_dev;
    cm_crc_init(&crc_dev, 16, 0x8005, 0xFFFF, 1, 1, 0, cm_crctable16_8005_ref);
    cm_crc_update(&crc_dev, p_data, size);
    return cm_crc_final(&crc_dev);
}

uint16_t cm_crc_xmodem(const void* p_data, uint16_t size)
{
    cm_crc_dev_t crc_dev;
    cm_crc_init(&crc_dev, 16, 0x1021, 0x0000, 0, 0, 0, cm_crctable16_1021);
    cm_crc_update(&crc_dev, p_data, size);
    return cm_crc_final(&crc_dev);
}

uint32_t cm_crc_crc32(const void* p_data, uint32_t size)
{
    cm_crc_dev_t crc_dev;
    cm_crc_init(&crc_dev,
                32,
                0x04c11db7,
                0xFFFFFFFF,
                1,
                1,
                0xFFFFFFFF,
                cm_crctable32_04c11db7_ref);
    cm_crc_update(&crc_dev, p_data, size);
    return cm_crc_final(&crc_dev);
}

// end of file
