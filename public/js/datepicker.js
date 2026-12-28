'use strict';

// lang and translations: views/templates/translatelibs.ejs. isMobile: functions.js.
/* global lang, translations, isMobile */

$(function () {
    //Make sure the targets exist
    if ($('#search-tools-date-slider').length) {

        //Constants
        const minDate = new Date(1991, 7, 6);
        const maxDate = new Date();
        const minYear = minDate.getFullYear();
        const maxYear = maxDate.getFullYear();
        const modal = $('#modal');
        const inputMask = { regex: "[0-3][0-9]\/[0-1][0-9]\/[1-2][0-9][0-9][0-9]", insertMode: false };

        //load modal datepicker template: a date box clicked before it has loaded opens the
        //modal once it has, and none when it fails to load
        const modalDatepickerContent = fetch('/partials/modal-datepicker?l='+lang)
            .then((response) => response.ok ? response.text() : Promise.reject(response));
        modalDatepickerContent.catch(() => {});

        //converts yyyymmdd into Date object
        let stringToDate = function (dateString) {
            return new Date(dateString.slice(0,4),dateString.slice(4,6)-1,dateString.slice(6,8));
        }

        //Updates the sliders' positions
        let updateSlider = function () {
            $('#slider-range').slider("values", 0, stringToDate($("#start-date").val()).getFullYear());
            $('#slider-range').slider("values", 1, stringToDate($("#end-date").val()).getFullYear());
        };

        //Updates the dates and the slider
        const updateDateSlider = function(newDate,type){
            $("#" + type + "-date").val([newDate.getFullYear(),('0'+(newDate.getMonth()+1)).slice(-2),('0'+newDate.getDate()).slice(-2)].join(''));
            $("#" + type + "-year").val(newDate.getFullYear());
            $("#" + type + "-day-month").val(newDate.getDate() + ' ' + $.datepicker.regional[lang].monthNamesShort[newDate.getMonth()]); //lang is global
            updateSlider();
        }
        //Sets up the logic in the modal
        let setupModalDatepicker = function (type) {
            const outInputId = type + '-date';
            const modalInputId = 'modal-datepicker-input';
            const modalInput = $('#' + modalInputId);

            $('#modal-datepicker-title').text(translations['modal-datepicker']['header'][type][lang]);

            const submitDate = function (newDate) {

                updateDateSlider(newDate,type)
                $('#modal-datepicker-datepicker').datepicker('setDate', newDate);
            }

            //Enter clicks on "ok" button: on keydown, as the keyup of an Enter that opened
            //the modal from a date box comes to this input, and without the key's default
            //action, which would press the date box the focus goes back to.
            modalInput.on('keydown', function (e) {
                if ((e.key !== undefined && e.key === 'Enter') || (e.keyCode !== undefined && e.keyCode === 13)) {
                    e.preventDefault();
                    $('#modal-datepicker-confirm-button').trigger('click')
                }
            });

            //Mask input
            modalInput.inputmask(inputMask);
            //Typing over a date, Inputmask 5 leaves the caret in front of a "/", where it
            //refuses the next digit (RobinHerbots/Inputmask#2840): step over the "/" first.
            modalInput.on('keydown', function (e) {
                const pos = this.selectionStart;
                if (/^\d$/.test(e.key) && this.value.charAt(pos) === '/') {
                    this.setSelectionRange(pos + 1, pos + 2);
                }
            });
            // default input value
            modalInput.val((() => {
                const outDateString = $('#' + outInputId).val()
                return (outDateString.slice(6,8)+'/'+outDateString.slice(4,6)+'/'+outDateString.slice(0,4))
            })());
            // on change input
            modalInput.on('change', function () {
                const dateInputValue = $(this).val();
                // prevent change the date when the user didn't finish inserting a full date on keyboard
                if (dateInputValue.replace('_', '').length == 10) {
                    // convert to yyyymmdd
                    const newDateString = dateInputValue.split('/').reverse().join('');
                    // update datepicker with newinput value
                    submitDate(stringToDate(newDateString));
                }
            });

            //jQuery UI draws the calendar again on each change of month, year or day.
            //After each drawing, the month and year selects are named by the labels of the
            //modal, each day by its full date, the chosen day is marked aria-current="true"
            //and today aria-current="date"; and the focus, which the drawing takes away
            //with the control that had it, goes to the new select or the chosen day.
            const datepicker = $('#modal-datepicker-datepicker');
            const fullDate = new Intl.DateTimeFormat(lang === 'pt' ? 'pt-PT' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
            let focused = null;
            datepicker.on('focusin', function (e) {
                const control = $(e.target);
                if (control.is('select.ui-datepicker-month')) {
                    focused = 'select.ui-datepicker-month';
                } else if (control.is('select.ui-datepicker-year')) {
                    focused = 'select.ui-datepicker-year';
                } else if (control.is('a')) {
                    focused = 'td.ui-datepicker-current-day a';
                }
            });
            new MutationObserver(() => {
                datepicker.find('select.ui-datepicker-month').attr('aria-labelledby', 'modal-datepicker-month-label');
                datepicker.find('select.ui-datepicker-year').attr('aria-labelledby', 'modal-datepicker-year-label');
                datepicker.find('td[data-handler="selectDay"] > a').each(function () {
                    const day = this.parentElement.dataset;
                    $(this).attr('aria-label', fullDate.format(new Date(day.year, day.month, Number(this.textContent))));
                });
                datepicker.find('td.ui-datepicker-today > a').attr('aria-current', 'date');
                datepicker.find('td.ui-datepicker-current-day > a').attr('aria-current', 'true');
                if (focused && document.activeElement === document.body) {
                    datepicker.find(focused).first().trigger('focus');
                }
            }).observe(datepicker[0], { childList: true, subtree: true });

            datepicker.datepicker({
                ...$.datepicker.regional[ lang ],
                monthNamesShort: $.datepicker.regional[ lang ].monthNames, //Display full month names
                defaultDate: stringToDate($('#' + outInputId).val()), // Set the date to highlight on first opening if the field is blank.
                inline: true,
                altField: '#' + modalInputId,
                dateFormat: "dd/mm/yy",
                changeMonth: true, // Whether the month should be rendered as a dropdown instead of text.
                changeYear: true, // Whether the year should be rendered as a dropdown instead of text
                yearRange: minYear + ":" + maxYear, // The range of years displayed in the year drop-down - minYear and maxYear are a global javascript variables
                minDate: type === 'start' ? minDate : stringToDate($('#start-date').val()),
                maxDate: type === 'end' ? maxDate : stringToDate($('#end-date').val()),
                // monthNamesShort: $.datepicker.regional[language].monthNames,
                onChangeMonthYear: function (y, m, i) {
                    var d = i.selectedDay;

                    // to prevent the problem when changing from a month with 31 days to a other month with <31 days
                    // the calendar were going to the first or second day of the next month
                    function getDaysInMonth(m, y) {
                        return m === 2 ? y & 3 || !(y % 25) && y & 15 ? 28 : 29 : 30 + (m + (m >> 3) & 1);
                    }
                    const minDay = Math.min(getDaysInMonth(m, y), d);
                    submitDate(new Date(y, m - 1, minDay));
                },
                onSelect: function (dateText) {
                    const newDateText = dateText.split('/').reverse().join('');
                    const newDate = stringToDate(newDateText);
                    submitDate(newDate);
                },
            });

            //OK button functionality
            $('#modal-datepicker-confirm-button').on('click', function () {
                const dateInputValue = $('#modal-datepicker-input').val();
                if (dateInputValue.replace('_', '').length == 10) {
                    const newDateText = dateInputValue.split('/').reverse().join('');
                    const newDate = stringToDate(newDateText);
                    // update datepicker with newinput value
                    submitDate(newDate);
                }
                $.modal.close();
            });
        }

        //The handles of the slider are sliders for assistive technologies too, named by
        //the hidden labels of the date slider, with the year as their value.
        const describeHandles = function (values) {
            $('#slider-range .ui-slider-handle').each(function (index) {
                $(this).attr({
                    role: 'slider',
                    'aria-labelledby': index === 0 ? 'slider-start-label' : 'slider-end-label',
                    'aria-valuemin': minYear,
                    'aria-valuemax': maxYear,
                    'aria-valuenow': values[index],
                });
            });
        };

        //Setup slider
        $("#slider-range").slider({
            range: true,
            min: minYear,
            max: maxYear,
            values: [minYear, maxYear],

            //Update datepickers visually as the user drags the slider
            slide: function (event, ui) {
                $("#start-year").val(ui.values[0]);
                $("#end-year").val(ui.values[1]);
                describeHandles(ui.values);
            },

            //Update the datepickers after the user drops the slider
            stop: function (event, ui) {
                let startDate = $('#start-date').val();
                let endDate = $('#end-date').val();

                $('#start-date').val(ui.values[0]+startDate.slice(4));
                $('#end-date').val(ui.values[1]+endDate.slice(4));

            },

            change: function (event, ui) {
                describeHandles(ui.values);
            }
        });
        describeHandles($('#slider-range').slider('values'));

        // The wheels of AnyPicker are made for touch: they can't be used with a keyboard.
        // A narrow window without a touch screen (a desktop browser zoomed in, which
        // isMobile() counts as mobile) gets the date picker dialog instead.
        const touchPicker = () => isMobile() && window.matchMedia('(pointer: coarse)').matches;

        //Create datepickers: the year and the day of each date box open them, by
        //mouse, touch or keyboard (both are buttons).
        ['start', 'end'].forEach(type => {
            $(".call-datepicker-" + type + "-year, #" + type + "-day-month").on('click', function () {
                if (touchPicker()){
                    const selectedDate = stringToDate($('#'+type+'-date').val());
                    $('#'+type+'-date').AnyPicker(
                        {
                            mode: "datetime",
                            dateTimeFormat: "dd MMM yyyy",
                            inputDateTimeFormat: "yyyyMMdd",
                            selectedDate: selectedDate,
                            minValue: type === 'start' ? minDate : stringToDate($('#start-date').val()),
                            maxValue: type === 'end' ? maxDate : stringToDate($('#end-date').val()),
                            theme: "iOS",
                            lang: lang,
                            onInit: function()
                            {
                                this.showOrHidePicker($('#'+type+'-date').val());
                            },
                            onChange: function(component_i,row_i,val){
                                updateDateSlider(val.date,type);
                            },
                            buttonClicked: function(buttonType){
                                if(buttonType == 'cancel'){
                                    updateDateSlider(selectedDate,type);
                                }
                            }
                        });
                } else {
                    modalDatepickerContent.then((content) => {
                        modal.html(content);
                        setupModalDatepicker(type);
                        modal.modal();
                        $('#modal-datepicker-input').trigger('select');
                        //The first digit selected: the caret of the mask, which types over
                        $('#modal-datepicker-input')[0].setSelectionRange(0, 1);
                    }, () => {});
                }
            });
        });

        $('#submit-search').on('submit', function () {
            const startDate = stringToDate($('#start-date'));
            const endDate = stringToDate($('#end-date'));
            if (startDate > endDate) {
                modal.html('<h4 class="modalTitle"><i class="fa" aria-hidden="true"></i> ' + 'ERRO' + '</h4>' + //FIX
                    '<div class="row"><a href="#close" rel="modal:close" class="col-xs-6 text-center leftAnchor modalOptions">OK</a></div>'
                );
                return false;
            }
            //Make sure pressing enter does not submit the search while modal is active
            if ($('.jquery-modal.blocker').length) {
                return false;
            }
            return true;
        });

        //Make sure slider is properly set
        updateSlider();
    }
});

