/**
 * \file cm_obj.c
 *
 * \brief Object interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#include "cm_def.h"
#include "string.h"
#include "cm_obj.h"

/** \brief List Head */
static cm_list_t __g_head = {&__g_head, &__g_head};

int cm_obj_register(cm_obj_t*      p_obj,
                    cm_obj_type_t* p_type,
                    const char*    name,
                    void*          p_mem)
{
    CM_ASSERT(p_type);
    CM_ASSERT(p_type->name);
    CM_ASSERT(p_obj);

    //Insert the type
    if (!p_type->node.next) {
        cm_list_init(&p_type->head);
        cm_list_insert_tail(&__g_head, &p_type->node);
    }

    p_obj->name  = name;
    p_obj->p_mem = p_mem;
    cm_list_insert_tail(&p_type->head, &p_obj->node);

    return 0;
}

int cm_obj_remove(cm_obj_t* p_obj)
{
    cm_list_remove(&p_obj->node);
    return 0;
}

cm_obj_type_t* cm_obj_find_type(const char* type)
{
    cm_obj_type_t* p_each   = CM_NULL;
    cm_obj_type_t* p_target = CM_NULL;

    cm_list_foreach(p_each, &__g_head, cm_obj_type_t, node)
    {
        if (strcmp(p_each->name, type) == 0) {
            p_target = p_each;
            break;
        }
    }

    return p_target;
}

void* cm_obj_first(const char* type)
{
    cm_obj_type_t* p_type = cm_obj_find_type(type);
    if (!p_type || cm_list_isempty(&p_type->head)) {
        return CM_NULL;
    }

    return cm_list_entry(p_type->head.next, cm_obj_t, node)->p_mem;
}

void* cm_obj_find_by_type(cm_obj_type_t* p_type, const char* name)
{
    cm_obj_t* p_each   = CM_NULL;
    cm_obj_t* p_target = CM_NULL;
    if (!p_type) {
        return CM_NULL;
    }

    cm_list_foreach(p_each, &p_type->head, cm_obj_t, node)
    {
        if (strcmp(p_each->name, name) == 0) {
            p_target = p_each;
            break;
        }
    }

    return p_target ? p_target->p_mem : CM_NULL;
}

void* cm_obj_find(const char* type, const char* name)
{
    return cm_obj_find_by_type(cm_obj_find_type(type), name);
}

void __print_type(cm_obj_type_t* p_type,
                  int            (*pfn_print)(const char* format, ...))
{
    cm_obj_t* p_each = CM_NULL;
    cm_list_foreach(p_each, &p_type->head, cm_obj_t, node)
    {
        pfn_print("*  %-*.*s *\n", 16, 16, p_each->name);
    }
}

void cm_obj_print(int (*pfn_print)(const char* format, ...))
{
    cm_obj_type_t* p_each = CM_NULL;

    cm_list_foreach(p_each, &__g_head, cm_obj_type_t, node)
    {
        pfn_print("\n\n");
        pfn_print("[%s]\n", p_each->name);
        pfn_print("*********************\n");
        __print_type(p_each, pfn_print);
        pfn_print("*********************\n");
    }
    pfn_print("\n");
}

//end file
