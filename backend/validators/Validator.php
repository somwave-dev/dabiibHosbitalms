<?php

class Validator
{
    public static function validate(array $data, array $rules): array
    {
        $errors = [];
        $out = [];
        foreach ($rules as $field => $ruleStr) {
            $ruleList = is_array($ruleStr) ? $ruleStr : explode('|', $ruleStr);
            $value = $data[$field] ?? null;
            $required = in_array('required', $ruleList, true);
            if ($value === null || $value === '') {
                if ($required) {
                    $errors[$field] = 'This field is required';
                }
                continue;
            }
            foreach ($ruleList as $rule) {
                if ($rule === 'required') {
                    continue;
                }
                if ($rule === 'email' && !filter_var($value, FILTER_VALIDATE_EMAIL)) {
                    $errors[$field] = 'Invalid email';
                } elseif ($rule === 'numeric' && !is_numeric($value)) {
                    $errors[$field] = 'Must be numeric';
                } elseif ($rule === 'integer' && filter_var($value, FILTER_VALIDATE_INT) === false) {
                    $errors[$field] = 'Must be an integer';
                } elseif (str_starts_with($rule, 'min:')) {
                    $min = (float) substr($rule, 4);
                    if (is_numeric($value) && (float) $value < $min) {
                        $errors[$field] = 'Must be at least ' . $min;
                    } elseif (!is_numeric($value) && strlen((string) $value) < $min) {
                        $errors[$field] = 'Too short';
                    }
                } elseif (str_starts_with($rule, 'max:')) {
                    $max = (float) substr($rule, 4);
                    if (is_numeric($value) && (float) $value > $max) {
                        $errors[$field] = 'Must be at most ' . $max;
                    } elseif (!is_numeric($value) && strlen((string) $value) > $max) {
                        $errors[$field] = 'Too long';
                    }
                } elseif (str_starts_with($rule, 'in:')) {
                    $allowed = explode(',', substr($rule, 3));
                    if (!in_array((string) $value, $allowed, true)) {
                        $errors[$field] = 'Invalid value';
                    }
                }
            }
            $out[$field] = $value;
        }
        if ($errors) {
            throw new AppException('Validation failed', 422, $errors);
        }
        return $out;
    }
}
